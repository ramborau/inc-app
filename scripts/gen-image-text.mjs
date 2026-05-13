// Pure text-to-image (no input photo) to prove the model can generate freely.
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3781";
const PROMPT = process.env.PROMPT
  || "A vibrant Pixar-style 3D animated portrait of three friendly Indian men in their 30s — one in a light blue shirt, one in a dark blue shirt, one in a black t-shirt — standing on a sunny mountain viewpoint with their arms around each other's shoulders. Big expressive eyes, smooth shading, cinematic studio lighting. Disney Pixar render style.";
const OUT = path.resolve("imgse-out-text.png");

const loginR = await fetch(`${BASE}/api/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: BASE },
  body: JSON.stringify({ email: "rahul@botpe.com", password: "rahul@botpe.com" }),
});
const cookie = (loginR.headers.get("set-cookie") || "").split(";")[0];
console.log(`Login: ${loginR.status}`);

const t0 = Date.now();
const r = await fetch(`${BASE}/api/ai/image`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: cookie, Origin: BASE },
  body: JSON.stringify({ prompt: PROMPT }),  // no image — pure text-to-image
});
console.log(`POST /api/ai/image (text-only) -> ${r.status} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

const j = await r.json();
if (!r.ok) { console.error(JSON.stringify(j, null, 2)); process.exit(1); }
console.log(`Model: ${j.model}`);

const m = String(j.data_url || "").match(/^data:image\/([a-zA-Z]+);base64,(.+)$/);
if (!m) { console.error("no data url"); process.exit(1); }
fs.writeFileSync(OUT, Buffer.from(m[2], "base64"));
console.log(`Saved: ${OUT} (${(Buffer.from(m[2], "base64").length / 1024).toFixed(0)}KB)`);
