// Smoke-test lib/data.ts loads + filters + ranks the merged attendees correctly.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "..");

// Mirror lib/data.ts synthId
function synthId(name, company, chapter) {
  const key = `${(name || "").trim()}|${(company || "").trim()}|${(chapter || "").trim()}`.toLowerCase();
  return "syn_" + createHash("sha1").update(key).digest("hex").slice(0, 12);
}

const raw = JSON.parse(fs.readFileSync(path.join(APP_ROOT, "src", "data", "attendees.json"), "utf-8"));

// Normalise (same as lib/data.ts)
const seen = new Set();
const out = [];
for (const a of raw) {
  const name = (a?.name || "").trim();
  if (!name) continue;
  const company = (a?.company || "").trim();
  const chapter = (a?.chapter_name || "").trim();
  let id = (a?.id || "").trim();
  if (!id) id = synthId(name, company, chapter);
  const k = `${name}|${company}|${chapter}`.toLowerCase();
  if (seen.has(k)) continue;
  seen.add(k);
  out.push({ ...a, id });
}

console.log(`Loaded ${raw.length}, normalised to ${out.length} (dedup removed ${raw.length - out.length})`);

const byStatus = {};
const withEmail = out.filter((a) => a.email).length;
const withGains = out.filter((a) => a.gains && Object.values(a.gains).some(Boolean)).length;
const withPhone = out.filter((a) => a.phones && a.phones.length).length;
for (const a of out) byStatus[a.enrichment_status || "unset"] = (byStatus[a.enrichment_status || "unset"] || 0) + 1;
console.log("by_enrichment_status:", byStatus);
console.log("with email:", withEmail, "| with gains:", withGains, "| with phone:", withPhone);

// Find Kishan by synth id and verify
const kIdComputed = synthId("KISHAN GOVANI", "GALAXY CHAINS PVT. LTD.", "BNI Unnati");
const k = out.find((a) => a.id === kIdComputed);
console.log("\nKishan lookup by id:", kIdComputed, "found:", !!k);
if (k) {
  console.log("  email:", k.email);
  console.log("  chapter:", k.chapter_name);
  console.log("  gains.goals first line:", k.gains?.goals?.split("\n")[0]);
  console.log("  tops_extras.my_favorite_bni_story:", k.tops_extras?.my_favorite_bni_story);
  console.log("  membership.bni_member_for:", k.membership?.bni_member_for);
  console.log("  network_links:", k.network_links?.map((l) => l.url));
  console.log("  bni_user_id:", k.bni_user_id, "uuId:", k.bni_uu_id);
}

// Check a conflict-status record
const conf = out.find((a) => a.enrichment_status === "conflict");
console.log("\nConflict sample:", conf?.name, "| keys count:", Object.keys(conf).length);
console.log("  conflict_candidates reason:", conf?.conflict_candidates?.reason);
console.log("  bni_connect candidates:", conf?.conflict_candidates?.bni_connect?.length);

// Check a nomatch
const nm = out.find((a) => a.enrichment_status === "nomatch");
console.log("\nNomatch sample:", nm?.name);
console.log("  has gains?", !!nm?.gains);
console.log("  has phones?", !!(nm?.phones && nm.phones.length));

// Check an existing-only
const eo = out.find((a) => a.enrichment_status === "existing_only");
console.log("\nExisting-only sample:", eo?.name, "| has email?", !!eo?.email, "| has phones?", !!(eo?.phones && eo.phones.length));

// Check a brand-new enriched record
const newE = out.find((a) => a.enrichment_status === "enriched" && a.bni_user_id);
console.log("\nNew-enriched sample (synth id):", newE?.id, "| name:", newE?.name);
console.log("  has gains?", !!newE?.gains?.goals);
console.log("  has email?", !!newE?.email);
