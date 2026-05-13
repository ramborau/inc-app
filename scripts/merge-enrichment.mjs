// Merge BNI Connect Global enrichment into attendees.json.
//
// Inputs (read-only):
//   ../../enhanced_profiles.json   (1905 deep-fetched)
//   ../../conflicts.json           (470 ambiguous, with up to 6 local-DB candidates each)
//   ../../nomatch.json             (342 no match)
//   ../../all_17_pages_data.json   (2717 INC source rows — the universe)
//   ./data/bni/shards/*.json       (71k local-DB rows — fallback for conflict/nomatch)
//   ./src/data/attendees.json      (existing 1963 — preserved)
//
// Outputs:
//   ./src/data/attendees.prev.json (backup of current)
//   ./src/data/attendees.json      (merged)
//   ./src/data/merge-report.json   (stats)
//
// Run from inc-app/: node scripts/merge-enrichment.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import libphonenumber from "google-libphonenumber";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "..");
const INC_DATA_ROOT = path.resolve(APP_ROOT, "..", "..");

const phoneUtil = libphonenumber.PhoneNumberUtil.getInstance();
const PNF = libphonenumber.PhoneNumberFormat;

// ---------- Helpers ----------

const norm = (s) => (s || "").toString().trim().toLowerCase();
const normCompact = (s) => norm(s).replace(/[^a-z0-9]/g, "");

function parsePhone(raw, phoneType, defaultRegion = "IN") {
  if (!raw) return null;
  const cleaned = String(raw).replace(/[^\d+]/g, "");
  if (cleaned.length < 6) return null;
  try {
    const p = phoneUtil.parse(cleaned, defaultRegion);
    if (!phoneUtil.isValidNumber(p)) return { raw: String(raw), valid: false, phone_type: phoneType };
    return {
      raw: String(raw),
      e164: phoneUtil.format(p, PNF.E164),
      international: phoneUtil.format(p, PNF.INTERNATIONAL),
      national: phoneUtil.format(p, PNF.NATIONAL),
      phone_type: phoneType,
      valid: true,
      country: phoneUtil.getRegionCodeForNumber(p) || defaultRegion,
    };
  } catch {
    return { raw: String(raw), valid: false, phone_type: phoneType };
  }
}

function buildPhones(personal_details) {
  const out = [];
  const seen = new Set();
  const tries = [
    [personal_details.mobile, "Mobile"],
    [personal_details.phone, "Phone"],
    [personal_details.direct_number, "Direct"],
    [personal_details.home_phone, "Home"],
    [personal_details.fax, "Fax"],
  ];
  for (const [raw, type] of tries) {
    const p = parsePhone(raw, type);
    if (!p) continue;
    const key = p.e164 || `raw:${p.raw}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

function joinAddress(pd) {
  if (!pd) return "";
  const parts = [pd.address_line_1, pd.address_line_2, pd.city, pd.state, pd.postcode, pd.country]
    .map((s) => (s || "").toString().trim())
    .filter(Boolean);
  return parts.join("\n");
}

function networkLinksObjToArr(obj) {
  if (!obj || typeof obj !== "object") return [];
  return Object.entries(obj)
    .filter(([, v]) => v && typeof v === "string")
    .map(([k, url]) => {
      const m = k.match(/connectiondetails\.([a-z]+)$/i);
      const type = m ? m[1].toLowerCase() : k;
      return { type, url };
    });
}

function isEmpty(v) {
  if (v == null) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

// fill-if-empty assignment helper
function ffe(target, key, candidate) {
  if (!isEmpty(target[key])) return;
  if (isEmpty(candidate)) return;
  target[key] = candidate;
}

// ---------- Load inputs ----------

function loadJson(p) {
  return JSON.parse(fs.readFileSync(p, "utf-8"));
}

console.log("Loading inputs...");
const ATT_PATH = path.join(APP_ROOT, "src", "data", "attendees.json");
const PRE_MUTATE_SNAPSHOT = fs.readFileSync(ATT_PATH, "utf-8");  // raw bytes for true backup
const existing = JSON.parse(PRE_MUTATE_SNAPSHOT);
const enriched = loadJson(path.join(INC_DATA_ROOT, "enhanced_profiles.json"));
const conflicts = loadJson(path.join(INC_DATA_ROOT, "conflicts.json"));
const nomatch = loadJson(path.join(INC_DATA_ROOT, "nomatch.json"));
const sourceInc = loadJson(path.join(INC_DATA_ROOT, "all_17_pages_data.json"));

const SHARDS_DIR = path.join(APP_ROOT, "data", "bni", "shards");
const localByName = new Map();
let totalLocal = 0;
for (const f of fs.readdirSync(SHARDS_DIR)) {
  if (!f.endsWith(".json")) continue;
  const j = loadJson(path.join(SHARDS_DIR, f));
  for (const m of j.members || []) {
    totalLocal++;
    const k = normCompact(m.name);
    if (!k) continue;
    if (!localByName.has(k)) localByName.set(k, []);
    localByName.get(k).push(m);
  }
}
console.log(`  existing=${existing.length}  enriched=${enriched.length}  conflicts=${conflicts.length}  nomatch=${nomatch.length}  source=${sourceInc.length}  local_db=${totalLocal}`);

// ---------- Index existing attendees ----------

// Primary key matches lib/data.ts:48 (synthId input): name|company|chapter, lowercased trim.
function primaryKey(name, company, chapter) {
  return `${(name || "").trim()}|${(company || "").trim()}|${(chapter || "").trim()}`.toLowerCase();
}

const existingByPrimary = new Map();
const existingByName = new Map();
const usedExisting = new WeakSet();  // track by object identity (most existing rows have id="")

for (const e of existing) {
  const pk = primaryKey(e.name, e.company, e.chapter_name);
  existingByPrimary.set(pk, e);
  const n = normCompact(e.name);
  if (!existingByName.has(n)) existingByName.set(n, []);
  existingByName.get(n).push(e);
}

// ---------- Index buckets by name+company (the source_input) ----------

const enrichedBySrcKey = new Map();
for (const r of enriched) {
  const k = primaryKey(r.source_input.name, r.source_input.company, "");
  enrichedBySrcKey.set(k, r);
}
const conflictsBySrcKey = new Map();
for (const r of conflicts) {
  const k = primaryKey(r.source_input.name, r.source_input.company, "");
  conflictsBySrcKey.set(k, r);
}
const nomatchBySrcKey = new Map();
for (const r of nomatch) {
  const k = primaryKey(r.source_input.name, r.source_input.company, "");
  nomatchBySrcKey.set(k, r);
}

// ---------- Stats ----------
const stats = {
  source_rows: sourceInc.length,
  overlap_merged: 0,
  new_added_enriched: 0,
  new_added_conflict: 0,
  new_added_nomatch: 0,
  existing_kept: 0,
  phone_added: 0,
  enrichment_via_local_db: 0,
  by_enrichment_status: { enriched: 0, conflict: 0, nomatch: 0, existing_only: 0 },
};

// ---------- Build final list ----------

function findExisting(srcRow, bestChapter) {
  // primary: name+company+chapter (best chapter from bucket if available)
  if (bestChapter) {
    const k = primaryKey(srcRow.name, srcRow.company, bestChapter);
    if (existingByPrimary.has(k)) return existingByPrimary.get(k);
  }
  // try with srcRow's own (no chapter in source for INC rows)
  const k2 = primaryKey(srcRow.name, srcRow.company, "");
  if (existingByPrimary.has(k2)) return existingByPrimary.get(k2);
  // name-only fallback if exactly one match
  const n = normCompact(srcRow.name);
  const list = existingByName.get(n) || [];
  if (list.length === 1) return list[0];
  // name + company match (any chapter)
  if (srcRow.company) {
    const targetCo = normCompact(srcRow.company);
    const hits = list.filter((e) => normCompact(e.company) === targetCo);
    if (hits.length === 1) return hits[0];
  }
  return null;
}

function applyEnrichedToAttendee(att, rec) {
  const pd = rec.personal_details || {};
  const prd = rec.professional_details || {};
  const top = rec.tops_profile || {};
  const gp = rec.gains_profile || {};
  const bx = rec.bio_extra || {};
  const mb = rec.membership || {};
  const id = rec.identifiers || {};

  // Flat fill-if-empty (preserve curated data)
  ffe(att, "company", rec.chosen?.company_name);
  ffe(att, "company_website", pd.website);
  ffe(att, "my_business", prd.business);
  ffe(att, "category", prd.primary_category);
  ffe(att, "profession", prd.primary_category && prd.secondary_category
    ? `${prd.primary_category} > ${prd.secondary_category}${prd.required_speciality ? " > " + prd.required_speciality : ""}`
    : null);
  ffe(att, "chapter_name", mb.chapter || rec.chosen?.chapter_name);
  ffe(att, "city", pd.city || rec.chosen?.city);
  ffe(att, "state", pd.state || rec.chosen?.state);
  ffe(att, "region", rec.chosen?.chapter_name ? null : null);  // no direct equivalent
  ffe(att, "ideal_referral", top.ideal_referral);
  ffe(att, "top_problem_solved", top.top_problem_solved);
  ffe(att, "top_product", top.top_product);
  ffe(att, "ideal_referral_partner", top.my_ideal_referral_partner);
  ffe(att, "company_address", joinAddress(pd));

  // profile_picture_url derive only if empty
  if (isEmpty(att.profile_picture_url) && id.profile_image_id) {
    att.profile_picture_url = `https://bni-india.in/web/open/appsCmsImageDownload?imageObjectId=${id.profile_image_id}`;
  }

  // Phones — add only e164 not already present.
  const newPhones = buildPhones(pd);
  if (!Array.isArray(att.phones)) att.phones = [];
  const existingE164 = new Set(att.phones.map((p) => p.e164).filter(Boolean));
  let added = 0;
  for (const p of newPhones) {
    if (p.e164 && existingE164.has(p.e164)) continue;
    att.phones.push(p);
    if (p.e164) existingE164.add(p.e164);
    added++;
  }
  stats.phone_added += added;
  if (!att.phone_primary || !att.phone_primary.e164) {
    att.phone_primary = att.phones.find((p) => p.valid) || att.phones[0] || null;
  }

  // social_links + network_links
  const netLinks = networkLinksObjToArr(pd.network_links);
  if (netLinks.length) {
    att.network_links = att.network_links || [];
    const seen = new Set(att.network_links.map((l) => l.url));
    for (const l of netLinks) if (!seen.has(l.url)) att.network_links.push(l);
    // also push LinkedIn into social_links if missing (existing convention)
    if (!Array.isArray(att.social_links)) att.social_links = [];
    for (const l of netLinks) {
      if (!att.social_links.includes(l.url)) att.social_links.push(l.url);
    }
  }

  // Additive blocks (always set when source has data — never collide with existing)
  if (pd.email) att.email = pd.email;
  if (pd.address_line_1 || pd.city || pd.postcode || pd.country) {
    att.address = {
      line1: pd.address_line_1 || "",
      line2: pd.address_line_2 || "",
      city: pd.city || "",
      state: pd.state || "",
      postcode: pd.postcode || "",
      country: pd.country || "",
      country_code: pd.country_code || "",
    };
  }
  if (gp && (gp.goals || gp.accomplishments || gp.interests || gp.networks || gp.skills)) {
    att.gains = {
      goals: gp.goals || "",
      accomplishments: gp.accomplishments || "",
      interests: gp.interests || "",
      networks: gp.networks || "",
      skills: gp.skills || "",
    };
  }
  if (top.my_favorite_bni_story || top.my_ideal_referral_partner) {
    att.tops_extras = {
      my_favorite_bni_story: top.my_favorite_bni_story || "",
      my_ideal_referral_partner: top.my_ideal_referral_partner || "",
    };
  }
  if (bx && Object.values(bx).some(Boolean)) {
    att.bio_extra = {
      years_in_business: bx.years_in_business ?? null,
      previous_jobs: bx.previous_jobs || "",
      hobbies_interests: bx.hobbies_interests || "",
      city_residence: bx.city_residence || "",
      city_years: bx.city_years ?? null,
      desire: bx.desire || "",
      something_no_one_knows: bx.something_no_one_knows || "",
      key_to_success: bx.key_to_success || "",
    };
  }
  if (mb && (mb.chapter_id || mb.role_info || mb.bni_member_for)) {
    att.membership = {
      chapter_id: mb.chapter_id || null,
      role_info: mb.role_info || "",
      bni_member_for: mb.bni_member_for || "",
      msp_status: mb.msp_status ?? null,
    };
  }
  if (prd.keywords) {
    att.keywords = prd.keywords
      .split(/[,;]/)
      .map((k) => k.trim())
      .filter(Boolean);
  }
  if (id.user_id) att.bni_user_id = String(id.user_id);
  if (id.uuId) att.bni_uu_id = id.uuId;
  att.enrichment_status = "enriched";
}

function pickLocalForName(srcRow) {
  const n = normCompact(srcRow.name);
  const list = localByName.get(n) || [];
  if (list.length === 1) return list[0];
  if (srcRow.company) {
    const co = normCompact(srcRow.company);
    const hits = list.filter((m) => {
      const mc = normCompact(m.company);
      return mc === co || (mc && co && (mc.includes(co) || co.includes(mc)));
    });
    if (hits.length === 1) return hits[0];
  }
  return null;
}

function applyLocalDbToAttendee(att, m) {
  if (!m) return false;
  let used = false;
  ffe(att, "company", m.company); used = true;
  ffe(att, "designation", m.designation);
  ffe(att, "profession", m.profession);
  ffe(att, "category", m.category);
  ffe(att, "chapter_name", m.chapter_name);
  ffe(att, "city", m.city);
  ffe(att, "state", m.state);
  ffe(att, "region", m.region);
  ffe(att, "company_address", m.company_address);
  ffe(att, "my_business", m.my_business);
  ffe(att, "profile_picture_url", m.profile_picture_url);
  ffe(att, "profile_url", m.profile_url);
  if (typeof m.is_director === "boolean") att.is_director = att.is_director || m.is_director;

  if (Array.isArray(m.phones) && m.phones.length) {
    if (!Array.isArray(att.phones)) att.phones = [];
    const e164s = new Set(att.phones.map((p) => p.e164).filter(Boolean));
    for (const p of m.phones) {
      if (p.e164 && e164s.has(p.e164)) continue;
      att.phones.push(p);
      if (p.e164) e164s.add(p.e164);
      stats.phone_added++;
      used = true;
    }
    if ((!att.phone_primary || !att.phone_primary.e164) && m.phone_primary) {
      att.phone_primary = m.phone_primary;
    }
  }
  return used;
}

function applyConflictToAttendee(att, conf) {
  const candidates = (conf.candidates || []).slice(0, 5).map((c) => ({
    user_id: c.user_id,
    name: `${c.first_name || ""} ${c.last_name || ""}`.trim(),
    company: c.company_name,
    chapter: c.chapter_name,
    city: c.city,
    state: c.state,
    category: c.category,
    speciality: c.speciality,
    nameScore: c.nameScore,
    companyScore: c.companyScore,
  }));
  const localCands = (conf.local_db_matches || []).slice(0, 3);
  att.conflict_candidates = { reason: conf.reason, bni_connect: candidates, local_db: localCands };
  att.enrichment_status = "conflict";

  // Try to fold in local-DB data if a unique match exists (by name+company)
  const localPick = pickLocalForName(conf.source_input);
  if (localPick && applyLocalDbToAttendee(att, localPick)) stats.enrichment_via_local_db++;
}

function applyNomatchToAttendee(att, nm) {
  att.enrichment_status = "nomatch";
  if (nm.top_candidate) {
    att.conflict_candidates = {
      reason: nm.reason,
      bni_connect: [{
        user_id: nm.top_candidate.user_id,
        name: `${nm.top_candidate.first_name || ""} ${nm.top_candidate.last_name || ""}`.trim(),
        company: nm.top_candidate.company_name,
        nameScore: nm.top_candidate.nameScore,
        companyScore: nm.top_candidate.companyScore,
      }],
    };
  }
  const localPick = pickLocalForName(nm.source_input);
  if (localPick && applyLocalDbToAttendee(att, localPick)) stats.enrichment_via_local_db++;
}

// Walk INC source — every row must end up in the final list
const finalNewRows = [];            // new rows (no existing match)

for (const src of sourceInc) {
  const name = src.name || "";
  const company = src.company || "";
  const designation = src.designation || "";
  const enrichedHit = enrichedBySrcKey.get(primaryKey(name, company, ""));
  const conflictHit = conflictsBySrcKey.get(primaryKey(name, company, ""));
  const nomatchHit = nomatchBySrcKey.get(primaryKey(name, company, ""));

  // Best chapter from bucket helps find existing
  const bestChapter =
    enrichedHit?.chosen?.chapter_name ||
    enrichedHit?.membership?.chapter ||
    conflictHit?.candidates?.[0]?.chapter_name ||
    nomatchHit?.top_candidate?.chapter_name ||
    "";

  const existingHit = findExisting(src, bestChapter);
  let att;
  if (existingHit) {
    att = existingHit;
    if (!usedExisting.has(att)) {
      usedExisting.add(att);
      stats.overlap_merged++;
    }
  } else {
    att = {
      id: "",  // synthId fills this at load
      name,
      company,
      designation,
      profession: "",
      category: "",
      chapter_name: "",
      city: "",
      state: "",
      region: "",
      company_address: "",
      company_website: "",
      my_business: "",
      avatar: "",
      profile_picture_url: "",
      profile_url: "",
      phones: [],
      phone_primary: null,
      social_links: [],
      ideal_referral: "",
      top_problem_solved: "",
      ideal_referral_partner: "",
      top_product: "",
      is_director: false,
      director_regions: [],
      cross_chapter: [],
    };
    finalNewRows.push(att);
    if (enrichedHit) stats.new_added_enriched++;
    else if (conflictHit) stats.new_added_conflict++;
    else stats.new_added_nomatch++;
  }

  // also fill designation if empty
  ffe(att, "designation", designation);

  if (enrichedHit) {
    applyEnrichedToAttendee(att, enrichedHit);
    stats.by_enrichment_status.enriched++;
  } else if (conflictHit) {
    applyConflictToAttendee(att, conflictHit);
    stats.by_enrichment_status.conflict++;
  } else if (nomatchHit) {
    applyNomatchToAttendee(att, nomatchHit);
    stats.by_enrichment_status.nomatch++;
  }

}

// Existing rows not touched by source walk → keep as-is, marked existing_only.
for (const e of existing) {
  if (usedExisting.has(e)) continue;
  if (!e.enrichment_status) e.enrichment_status = "existing_only";
  stats.existing_kept++;
  stats.by_enrichment_status.existing_only++;
}

// Final list = all existing (mutated in place) + new rows, sorted by name.
const finalList = existing.concat(finalNewRows);
finalList.sort((a, b) => (a.name || "").localeCompare(b.name || "", "en", { sensitivity: "base" }));

// ---------- Write outputs ----------

const SRC_DATA = path.join(APP_ROOT, "src", "data");
const PREV_PATH = path.join(SRC_DATA, "attendees.prev.json");
const OUT_PATH = path.join(SRC_DATA, "attendees.json");
const REPORT_PATH = path.join(SRC_DATA, "merge-report.json");

fs.writeFileSync(PREV_PATH, PRE_MUTATE_SNAPSHOT);  // exact bytes of the file we read
fs.writeFileSync(OUT_PATH, JSON.stringify(finalList, null, 2));

stats.final_record_count = finalList.length;
stats.finished_at = new Date().toISOString();
fs.writeFileSync(REPORT_PATH, JSON.stringify(stats, null, 2));

console.log("\n=== MERGE DONE ===");
console.log(JSON.stringify(stats, null, 2));
