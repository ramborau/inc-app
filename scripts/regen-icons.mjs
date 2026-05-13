// Regenerate every launcher icon with the artwork properly centered inside
// the platform-specific "safe zone". Without this the OS mask (Android squircle,
// Chrome PWA circle) clips the edges of the logo.
//
//   Android adaptive-icon foreground: safe zone is the inner 66/108 = 61%.
//     We pad to 65% of canvas so we still have a hair of slack.
//   PWA maskable icon: safe zone is the inner 80%. We pad to 78%.
//   Legacy ic_launcher.png / ic_launcher_round.png: not masked by the OS, but
//     phones still apply rounded corners; keep artwork at ~78% of the tile.
//
// Source: public/app.png (the 2000x2000 master with white-ish bg). We strip the
// near-white background so the artwork floats on the adaptive-icon background
// colour, and re-paint a white tile underneath for the legacy fallbacks.

import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "public", "app.png");
const ANDROID_RES = path.join(ROOT, "android", "app", "src", "main", "res");

const ADAPTIVE_FG = [
  { dir: "mipmap-mdpi", size: 108 },
  { dir: "mipmap-hdpi", size: 162 },
  { dir: "mipmap-xhdpi", size: 216 },
  { dir: "mipmap-xxhdpi", size: 324 },
  { dir: "mipmap-xxxhdpi", size: 432 },
];

const LEGACY_ICON = [
  { dir: "mipmap-mdpi", size: 48 },
  { dir: "mipmap-hdpi", size: 72 },
  { dir: "mipmap-xhdpi", size: 96 },
  { dir: "mipmap-xxhdpi", size: 144 },
  { dir: "mipmap-xxxhdpi", size: 192 },
];

// 65% inner-art for adaptive foreground (safe), 78% for maskable PWA, 78% for legacy tiles.
const ADAPTIVE_ART_FRAC = 0.65;
const MASKABLE_ART_FRAC = 0.78;
const LEGACY_ART_FRAC = 0.78;

// Trim near-white background from the master so the logo sits on a transparent
// canvas. Threshold tuned for a 2000x2000 logo on a slightly off-white plate.
async function transparentArtBuffer() {
  // Tight crop around opaque content first; sharp's .trim() removes uniform
  // borders by colour-difference. We then re-canvas to a perfect square.
  const trimmed = await sharp(SRC)
    .removeAlpha()           // ensure RGB
    .flatten({ background: "#ffffff" })
    .trim({ threshold: 8 })  // strip the white plate
    .toBuffer();
  const meta = await sharp(trimmed).metadata();
  const w = meta.width || 1, h = meta.height || 1;
  const side = Math.max(w, h);
  const pad = {
    top: Math.floor((side - h) / 2),
    bottom: Math.ceil((side - h) / 2),
    left: Math.floor((side - w) / 2),
    right: Math.ceil((side - w) / 2),
  };
  // Now we have a square art tile with the logo centered, no surrounding white.
  return sharp(trimmed)
    .extend({ ...pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

async function makeForegroundPng(art, canvas) {
  const artSize = Math.round(canvas * ADAPTIVE_ART_FRAC);
  const artBuf = await sharp(art).resize(artSize, artSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  return sharp({
    create: { width: canvas, height: canvas, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: artBuf, gravity: "center" }])
    .png()
    .toBuffer();
}

async function makeLegacyTile(art, canvas) {
  const artSize = Math.round(canvas * LEGACY_ART_FRAC);
  const artBuf = await sharp(art).resize(artSize, artSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  return sharp({
    create: { width: canvas, height: canvas, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
  })
    .composite([{ input: artBuf, gravity: "center" }])
    .png()
    .toBuffer();
}

async function makeRoundLegacyTile(art, canvas) {
  // Same as legacy tile but clipped to a circle so older launchers that use
  // ic_launcher_round.png don't show a square.
  const tile = await makeLegacyTile(art, canvas);
  const r = canvas / 2;
  const mask = Buffer.from(
    `<svg width="${canvas}" height="${canvas}"><circle cx="${r}" cy="${r}" r="${r}" fill="#fff"/></svg>`
  );
  return sharp(tile)
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function makePwaMaskable(art, canvas) {
  const artSize = Math.round(canvas * MASKABLE_ART_FRAC);
  const artBuf = await sharp(art).resize(artSize, artSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  // White background bleeds to the edges so Chrome's circle mask shows brand white.
  return sharp({
    create: { width: canvas, height: canvas, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
  })
    .composite([{ input: artBuf, gravity: "center" }])
    .png()
    .toBuffer();
}

async function main() {
  if (!fs.existsSync(SRC)) {
    console.error("Master logo not found:", SRC);
    process.exit(1);
  }
  console.log("Trimming + centering master logo from", SRC);
  const art = await transparentArtBuffer();
  console.log("  art tile prepped");

  // Android adaptive-icon foregrounds
  for (const { dir, size } of ADAPTIVE_FG) {
    const out = path.join(ANDROID_RES, dir, "ic_launcher_foreground.png");
    fs.writeFileSync(out, await makeForegroundPng(art, size));
    console.log(`  wrote ${dir}/ic_launcher_foreground.png (${size}x${size})`);
  }

  // Legacy ic_launcher.png + ic_launcher_round.png
  for (const { dir, size } of LEGACY_ICON) {
    fs.writeFileSync(path.join(ANDROID_RES, dir, "ic_launcher.png"), await makeLegacyTile(art, size));
    fs.writeFileSync(path.join(ANDROID_RES, dir, "ic_launcher_round.png"), await makeRoundLegacyTile(art, size));
    console.log(`  wrote ${dir}/ic_launcher.png + ic_launcher_round.png (${size}x${size})`);
  }

  // PWA maskable icons in public/
  fs.writeFileSync(path.join(ROOT, "public", "icon-192.png"), await makePwaMaskable(art, 192));
  fs.writeFileSync(path.join(ROOT, "public", "icon-512.png"), await makePwaMaskable(art, 512));
  fs.writeFileSync(path.join(ROOT, "public", "apple-touch-icon.png"), await makePwaMaskable(art, 180));
  fs.writeFileSync(path.join(ROOT, "public", "favicon.png"), await makePwaMaskable(art, 64));
  console.log("  wrote public/icon-192.png + icon-512.png + apple-touch-icon.png + favicon.png");

  console.log("Done.");
}

main().catch(err => { console.error(err); process.exit(1); });
