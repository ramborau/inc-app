// Export all Pune-based INC attendees to CSV.
// Matches by city / region / address.city (case-insensitive substring).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "..");

const attendees = JSON.parse(fs.readFileSync(path.join(APP_ROOT, "src", "data", "attendees.json"), "utf-8"));

const isPune = (a) =>
  /pune/i.test(a.city || "") ||
  /pune/i.test(a.region || "") ||
  /pune/i.test(a.address?.city || "") ||
  /pune/i.test(a.company_address || "");

const pune = attendees.filter(isPune);

// CSV helpers
const csvEscape = (v) => {
  if (v == null) return "";
  let s = String(v);
  s = s.replace(/\r/g, "").replace(/\n/g, " ").trim();
  if (s.includes(",") || s.includes('"')) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
};

const truncate = (s, n) => {
  if (!s) return "";
  const trimmed = String(s).replace(/\r/g, "").replace(/\n/g, " ").trim();
  return trimmed.length > n ? trimmed.slice(0, n - 1) + "…" : trimmed;
};

const cols = [
  ["Name", (a) => a.name],
  ["Company", (a) => a.company],
  ["Designation", (a) => a.designation],
  ["Profession", (a) => a.profession],
  ["Category", (a) => a.category],
  ["Chapter", (a) => a.chapter_name],
  ["City", (a) => a.city || a.address?.city],
  ["Region", (a) => a.region],
  ["State", (a) => a.state || a.address?.state],
  ["Postcode", (a) => a.address?.postcode],
  ["Email", (a) => a.email],
  ["Phone (Primary)", (a) => a.phone_primary?.e164 || a.phones?.[0]?.e164],
  ["All Phones", (a) => (a.phones || []).map((p) => p.e164).filter(Boolean).join("; ")],
  ["Website", (a) => a.company_website],
  ["LinkedIn", (a) => a.network_links?.find((l) => /linkedin/i.test(l.type || l.url))?.url],
  ["Address", (a) => a.company_address || [a.address?.line1, a.address?.line2, a.address?.city, a.address?.state, a.address?.postcode, a.address?.country].filter(Boolean).join(", ")],
  ["BNI Member For", (a) => a.membership?.bni_member_for],
  ["Ideal Referral", (a) => truncate(a.ideal_referral, 300)],
  ["Top Product", (a) => truncate(a.top_product, 300)],
  ["Top Problem Solved", (a) => truncate(a.top_problem_solved, 300)],
  ["Ideal Referral Partner", (a) => truncate(a.ideal_referral_partner || a.tops_extras?.my_ideal_referral_partner, 200)],
  ["My Business", (a) => truncate(a.my_business, 500)],
  ["Goals", (a) => truncate(a.gains?.goals, 300)],
  ["Accomplishments", (a) => truncate(a.gains?.accomplishments, 300)],
  ["Interests", (a) => truncate(a.gains?.interests, 200)],
  ["Networks", (a) => truncate(a.gains?.networks, 200)],
  ["Skills", (a) => truncate(a.gains?.skills, 200)],
  ["My Favorite BNI Story", (a) => truncate(a.tops_extras?.my_favorite_bni_story, 200)],
  ["Years In Business", (a) => a.bio_extra?.years_in_business],
  ["BNI User ID", (a) => a.bni_user_id],
  ["BNI Profile URL", (a) => a.bni_user_id ? `https://www.bniconnectglobal.com/web/secure/networkHome?userId=${a.bni_user_id}` : ""],
  ["Enrichment Status", (a) => a.enrichment_status],
];

const header = cols.map((c) => csvEscape(c[0])).join(",");
const rows = pune
  .sort((a, b) => (a.name || "").localeCompare(b.name || "", "en", { sensitivity: "base" }))
  .map((a) => cols.map(([, fn]) => csvEscape(fn(a))).join(","));

const csv = "﻿" + [header, ...rows].join("\n");  // BOM so Excel opens UTF-8 correctly

const OUT_PATH = path.resolve(APP_ROOT, "..", "..", "pune-attendees.csv");
fs.writeFileSync(OUT_PATH, csv, "utf-8");

console.log(`Wrote ${pune.length} Pune attendees → ${OUT_PATH}`);
// Quick breakdown
const byStatus = {};
const byChapter = {};
for (const a of pune) {
  byStatus[a.enrichment_status || "unset"] = (byStatus[a.enrichment_status || "unset"] || 0) + 1;
  if (a.chapter_name) byChapter[a.chapter_name] = (byChapter[a.chapter_name] || 0) + 1;
}
console.log("By enrichment_status:", byStatus);
console.log("Top chapters:");
for (const [c, n] of [...Object.entries(byChapter)].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
  console.log("  ", c.padEnd(30), n);
}
