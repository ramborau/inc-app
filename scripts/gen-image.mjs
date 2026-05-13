// One-shot test: POST imgse.png as input image to /api/ai/image with a transform prompt.
// Saves the AI-generated image to imgse-out.png so the user can inspect it.
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3781";
const USER = "rahul@botpe.com";
const PASS = "rahul@botpe.com";
const IN = path.resolve("imgse.png");
const OUT = path.resolve("imgse-out.png");

const PROMPT = process.env.PROMPT
  || "Transform these three men into a friendly Pixar-style 3D animated portrait. Keep their faces and identity recognizable. Studio lighting, vibrant colors, smooth shading.";

if (!fs.existsSync(IN)) {
  console.error(`Missing ${IN}`); process.exit(1);
}
const b64 = fs.readFileSync(IN).toString("base64");
const dataUrl = `data:image/png;base64,${b64}`;
console.log(`Input: ${IN} (${(b64.length / 1024).toFixed(0)}KB base64)`);

// Login → cookie
const loginR = await fetch(`${BASE}/api/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: BASE },
  body: JSON.stringify({ email: USER, password: PASS }),
});
if (!loginR.ok) { console.error(`Login failed: ${loginR.status}`); process.exit(1); }
const setCookie = loginR.headers.get("set-cookie") || "";
const cookie = setCookie.split(";")[0];
console.log(`Login: ${loginR.status}`);

// Generate
console.log(`Calling /api/ai/image with prompt: "${PROMPT.slice(0, 80)}..."`);
const t0 = Date.now();
const r = await fetch(`${BASE}/api/ai/image`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: cookie, Origin: BASE },
  body: JSON.stringify({
    prompt: PROMPT,
    image: dataUrl,
    caption: "Pixar transform from imgse.png",
  }),
});
const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`Response: ${r.status} in ${elapsed}s`);

const j = await r.json();
if (!r.ok) {
  console.error(`Error: ${JSON.stringify(j, null, 2)}`);
  process.exit(1);
}

console.log(`Generated id: ${j.id}`);
console.log(`Model used: ${j.model || "(unknown)"}`);
if (process.env.DEBUG) console.log(`Full response keys: ${Object.keys(j).join(", ")}`);

// Decode and save
const m = String(j.data_url || "").match(/^data:image\/([a-zA-Z]+);base64,(.+)$/);
if (!m) {
  console.error("Response did not include a data URL");
  console.log(JSON.stringify(j, null, 2));
  process.exit(1);
}
const [, ext, raw] = m;
const buf = Buffer.from(raw, "base64");
fs.writeFileSync(OUT.replace(/\.png$/, `.${ext}`), buf);
console.log(`Saved: ${OUT.replace(/\.png$/, `.${ext}`)} (${(buf.length / 1024).toFixed(0)}KB)`);
console.log(`DB row id: ${j.id} — visible in /gallery`);
