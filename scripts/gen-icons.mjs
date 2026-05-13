// Generate app icons from /app.png (root) into public + Android mipmaps.
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd(), "..");
const src = path.join(root, "app.png");
if (!fs.existsSync(src)) {
  console.error("app.png not found at", src);
  process.exit(1);
}

const project = process.cwd();
const pub = path.join(project, "public");

// PWA + iOS
const webSizes = [
  { size: 192, name: "icon-192.png" },
  { size: 512, name: "icon-512.png" },
  { size: 180, name: "apple-touch-icon.png" },
  { size: 32, name: "favicon.png" },
];

// Android mipmaps (legacy launcher + foreground for adaptive)
const androidDpis = [
  { dir: "mipmap-mdpi",    legacy: 48,   foreground: 108 },
  { dir: "mipmap-hdpi",    legacy: 72,   foreground: 162 },
  { dir: "mipmap-xhdpi",   legacy: 96,   foreground: 216 },
  { dir: "mipmap-xxhdpi",  legacy: 144,  foreground: 324 },
  { dir: "mipmap-xxxhdpi", legacy: 192,  foreground: 432 },
];

async function run() {
  for (const { size, name } of webSizes) {
    const out = path.join(pub, name);
    await sharp(src).resize(size, size).png().toFile(out);
    console.log("wrote", out);
  }

  const androidRes = path.join(project, "android", "app", "src", "main", "res");
  for (const { dir, legacy, foreground } of androidDpis) {
    const target = path.join(androidRes, dir);
    fs.mkdirSync(target, { recursive: true });

    // Legacy launcher icons
    await sharp(src).resize(legacy, legacy).png().toFile(path.join(target, "ic_launcher.png"));
    await sharp(src).resize(legacy, legacy).png().toFile(path.join(target, "ic_launcher_round.png"));
    // Foreground for adaptive icon (oversized so the inner art shows after masking)
    await sharp(src)
      .resize(foreground, foreground, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(path.join(target, "ic_launcher_foreground.png"));
    console.log("wrote android", dir);
  }
}

run().catch((e) => { console.error(e); process.exit(1); });
