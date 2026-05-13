// Headless Playwright smoke against local dev (port 3779).
// Logs in as Rahul, visits every major page, captures console/page errors,
// then walks through booking on /v/bookings (Vrushasen) end to end.

import { chromium } from "playwright";

const BASE = process.env.BASE_URL || "http://localhost:3779";
const USER = "rahul@botpe.com";
const PASS = "rahul@botpe.com";

const PAGES_AUTHED = [
  "/", "/tasks", "/contacts", "/me", "/bni", "/scan", "/scanned",
  "/shared", "/stats", "/aimax", "/aimax/all", "/aimax/leads",
  "/aimax/filters", "/aimax/stats", "/ai", "/gallery",
];
const PAGES_PUBLIC = ["/login", "/bookings", "/s/bookings", "/v/bookings"];

const errors = [];
function record(label, msg) { errors.push(`${label}: ${msg}`); }

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();

// Conflict-by-design responses we expect (e.g., re-booking same slot)
let allowExpected409 = false;
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const text = m.text();
  if (allowExpected409 && /\b409\b/.test(text)) return;
  record(`console@${page.url()}`, text);
});
page.on("pageerror", (e) => record(`pageerror@${page.url()}`, e.message));
page.on("response", (r) => {
  if (r.status() >= 500) record(`http500@${r.url()}`, String(r.status()));
});

console.log("== Public pages (no auth) ==");
for (const path of PAGES_PUBLIC) {
  const r = await page.goto(BASE + path, { waitUntil: "domcontentloaded", timeout: 30_000 });
  console.log(`  ${path} -> ${r?.status()}`);
}

console.log("\n== Login (via API to avoid rate-limit on rerun) ==");
const apiResp = await ctx.request.post(BASE + "/api/auth/login", {
  headers: { "Content-Type": "application/json", Origin: BASE },
  data: { email: USER, password: PASS },
});
console.log(`  POST /api/auth/login -> ${apiResp.status()}`);
if (apiResp.status() !== 200) {
  record("login", `api login failed status=${apiResp.status()}`);
  await browser.close();
  process.exit(1);
}
// Cookies set by ctx.request are auto-shared with page navigations in same context.
await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
console.log(`  landed at: ${page.url()}`);

console.log("\n== Authenticated pages ==");
for (const path of PAGES_AUTHED) {
  const r = await page.goto(BASE + path, { waitUntil: "domcontentloaded", timeout: 45_000 });
  const title = await page.title();
  console.log(`  ${path} -> ${r?.status()} | title="${title.slice(0, 60)}"`);
}

console.log("\n== UI assertions on /tasks ==");
await page.goto(BASE + "/tasks", { waitUntil: "domcontentloaded" });
const taskBody = await page.textContent("body");
for (const expect of ["Vimal", "Rajesh", "WhatsApp"]) {
  const ok = taskBody?.includes(expect);
  console.log(`  /tasks contains "${expect}": ${ok}`);
  if (!ok) record("/tasks", `missing "${expect}"`);
}

console.log("\n== UI assertions on /shared ==");
await page.goto(BASE + "/shared", { waitUntil: "domcontentloaded" });
const sharedBody = await page.textContent("body");
for (const expect of ["Sachin", "Vrushasen"]) {
  const ok = sharedBody?.includes(expect);
  console.log(`  /shared mentions "${expect}": ${ok}`);
  if (!ok) record("/shared", `missing "${expect}"`);
}

console.log("\n== Booking flow on /v/bookings (Vrushasen) ==");
await page.goto(BASE + "/v/bookings", { waitUntil: "domcontentloaded" });
const bodyV = await page.textContent("body");
console.log(`  page mentions "Vrushasen": ${bodyV?.includes("Vrushasen")}`);
console.log(`  page mentions "Stationery": ${bodyV?.includes("Stationery")}`);

// Pick a slot+date guaranteed to be free (random future date) so the test is idempotent.
console.log("\n== Submit booking POST through browser (same-origin) ==");
const futureDate = new Date(Date.now() + 30 * 86400_000 + Math.floor(Math.random() * 60) * 86400_000)
  .toISOString().slice(0, 10);
const bookResult = await page.evaluate(async (d) => {
  const r = await fetch("/api/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      owner_id: "u_vrushasen",
      first_name: "Playwright",
      last_name: "Smoke",
      phone_e164: "+919999000111",
      phone_country: "IN",
      date: d,
      slot: "9-12",
    }),
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}, futureDate);
console.log(`  POST /api/bookings (date=${futureDate}, slot=9-12) status=${bookResult.status} ok=${!!bookResult.body?.ok}`);
if (!bookResult.body?.ok) record("/v/bookings", `booking failed: ${JSON.stringify(bookResult.body)}`);

const avail = await page.evaluate(async (d) => {
  const r = await fetch(`/api/bookings/availability?owner_id=u_vrushasen&date=${d}`);
  return r.json();
}, futureDate);
console.log(`  availability for ${futureDate}: ${JSON.stringify(avail.booked)}`);
if (!avail.booked?.includes("9-12")) record("/v/bookings", "9-12 not in booked list after POST");

// Re-submitting the same slot should now 409 (proves slot uniqueness)
allowExpected409 = true;
const conflict = await page.evaluate(async (d) => {
  const r = await fetch("/api/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      owner_id: "u_vrushasen", first_name: "Twice", last_name: "Booker",
      phone_e164: "+919999000222", phone_country: "IN", date: d, slot: "9-12",
    }),
  });
  return { status: r.status };
}, futureDate);
console.log(`  Same-slot retry status=${conflict.status} (expected 409)`);
if (conflict.status !== 409) record("/v/bookings", `expected 409 on duplicate, got ${conflict.status}`);
allowExpected409 = false;

await browser.close();

if (errors.length) {
  console.log(`\n== ${errors.length} ISSUES ==`);
  for (const e of errors) console.log("  • " + e);
  process.exit(1);
}
console.log("\n✓ Smoke passed: no console errors, no 5xx, no missing UI text.");
