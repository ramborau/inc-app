import attendeesData from "@/data/attendees.json";
import { createHash } from "node:crypto";

// Module-scope caches that survive across requests in a warm serverless instance.
const _searchBlobs = new Map<string, string>();
const _rankCache = new Map<string, string[]>(); // key = "q::about" → ordered ids

export type Phone = {
  raw?: string;
  e164?: string;
  international?: string;
  national?: string;
  phone_type?: string;
  valid?: boolean;
  country?: string;
};

export type Attendee = {
  id: string;
  name: string;
  company: string;
  designation: string;
  profession: string;
  category: string;
  chapter_name: string;
  city: string;
  state: string;
  region: string;
  company_address: string;
  company_website: string;
  my_business: string;
  avatar: string;
  profile_picture_url: string;
  profile_url: string;
  phones: Phone[];
  phone_primary: Phone | null;
  social_links: string[];
  ideal_referral: string;
  top_problem_solved: string;
  ideal_referral_partner: string;
  top_product: string;
  is_director: boolean;
  director_regions: string[];
  cross_chapter: any[];
  // Enrichment fields (additive — populated by scripts/merge-enrichment.mjs from BNI Connect Global).
  email?: string;
  address?: { line1?: string; line2?: string; city?: string; state?: string; postcode?: string; country?: string; country_code?: string };
  gains?: { goals?: string; accomplishments?: string; interests?: string; networks?: string; skills?: string };
  tops_extras?: { my_favorite_bni_story?: string; my_ideal_referral_partner?: string };
  bio_extra?: {
    years_in_business?: number | string | null;
    previous_jobs?: string;
    hobbies_interests?: string;
    city_residence?: string;
    city_years?: number | string | null;
    desire?: string;
    something_no_one_knows?: string;
    key_to_success?: string;
  };
  membership?: { chapter_id?: number | string | null; role_info?: string; bni_member_for?: string; msp_status?: boolean | null };
  network_links?: Array<{ type: string; url: string }>;
  bni_user_id?: string;
  bni_uu_id?: string;
  keywords?: string[];
  enrichment_status?: "enriched" | "conflict" | "nomatch" | "existing_only";
  conflict_candidates?: {
    reason?: string;
    bni_connect?: Array<{ user_id?: number; name?: string; company?: string; chapter?: string; city?: string; state?: string; category?: string; speciality?: string; nameScore?: number; companyScore?: number }>;
    local_db?: Array<{ name?: string; company?: string; chapter_name?: string; city?: string; region?: string; phone?: string; profile_url?: string }>;
  };
};

function synthId(name: string, company: string, chapter: string): string {
  const key = `${(name || "").trim()}|${(company || "").trim()}|${(chapter || "").trim()}`.toLowerCase();
  return "syn_" + createHash("sha1").update(key).digest("hex").slice(0, 12);
}

// Normalise the raw attendee list:
//  - Generate stable synthetic IDs for entries with empty/missing id (BNI scrape often
//    leaves id="" — this caused 30+ "Renu Gupta" duplicates and the multi-picker bug
//    where every empty-id row aliased to the same key in Maps and Sets).
//  - De-duplicate by composite key (name|company|chapter), keeping the first occurrence.
function normaliseAttendees(raw: any[]): Attendee[] {
  const seen = new Set<string>();
  const out: Attendee[] = [];
  for (const a of raw) {
    const name = (a?.name || "").trim();
    if (!name) continue;
    const company = (a?.company || "").trim();
    const chapter = (a?.chapter_name || "").trim();
    let id: string = (a?.id || "").trim();
    if (!id) id = synthId(name, company, chapter);
    const dedupeKey = `${name}|${company}|${chapter}`.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({ ...a, id } as Attendee);
  }
  return out;
}

export const ATTENDEES: Attendee[] = normaliseAttendees(attendeesData as unknown as any[]);

const _incIdSet = new Set(ATTENDEES.map(a => a.id));
/** Returns true when the given id belongs to an INC delegate. */
export function isIncId(id: string | null | undefined): boolean {
  return !!id && _incIdSet.has(id);
}

export function uniqueValues<T extends keyof Attendee>(field: T): string[] {
  const set = new Set<string>();
  for (const a of ATTENDEES) {
    const v = a[field] as unknown as string;
    if (typeof v === "string" && v.trim()) set.add(v.trim());
  }
  return Array.from(set).sort();
}

export type Filters = {
  q?: string;
  cities?: string[];
  states?: string[];
  regions?: string[];
  categories?: string[];
  chapters?: string[];
  is_director?: boolean;
  has_phone?: boolean;
  has_email?: boolean;
};

// Lightweight scoring: rank attendees by token-overlap against a query/about-business blob.
const STOP = new Set(["the","and","for","with","that","this","from","your","our","into","over","under","about","very","more","than","into","they","their","have","has","are","is","was","will","not","but","any","all","can","may","one","two","like","just","new","best","old","good","top","get","you","your"]);
function tokens(s: string): Set<string> {
  return new Set(
    (s || "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(t => t.length >= 3 && !STOP.has(t))
  );
}

function blobFor(a: Attendee): string {
  let b = _searchBlobs.get(a.id);
  if (b === undefined) {
    const g = a.gains || {};
    const bx = a.bio_extra || {};
    const te = a.tops_extras || {};
    b = [
      a.name, a.company, a.profession, a.category, a.chapter_name, a.city, a.region,
      a.ideal_referral, a.ideal_referral_partner, a.top_product, a.my_business, a.designation,
      a.email,
      g.goals, g.accomplishments, g.interests, g.networks, g.skills,
      te.my_favorite_bni_story, te.my_ideal_referral_partner,
      bx.previous_jobs, bx.hobbies_interests, bx.desire, bx.key_to_success,
      a.keywords?.join(" "),
    ].filter(Boolean).join(" ").toLowerCase();
    _searchBlobs.set(a.id, b);
  }
  return b;
}

export function rankAttendees(list: Attendee[], query: string, about: string, opts?: { boostDirector?: boolean; mustHavePhone?: boolean }) {
  const qTokens = new Set([...tokens(query), ...tokens(about)]);
  if (qTokens.size === 0) return list;
  const cacheKey = list === ATTENDEES && !opts ? `${query}::${about}` : "";
  if (cacheKey) {
    const cached = _rankCache.get(cacheKey);
    if (cached) {
      const byId = new Map(list.map(a => [a.id, a]));
      return cached.map(id => byId.get(id)!).filter(Boolean);
    }
  }
  const scored: { a: Attendee; score: number }[] = [];
  for (const a of list) {
    const blob = blobFor(a);
    let score = 0;
    for (const t of qTokens) if (blob.includes(t)) score++;
    if (opts?.boostDirector && a.is_director) score += 3;
    if (opts?.mustHavePhone && (a.phones?.length || 0) === 0) { score = -1; }
    if (score > 0) scored.push({ a, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const result = scored.map(x => x.a);
  if (cacheKey) _rankCache.set(cacheKey, result.map(a => a.id));
  return result;
}

export function applyFilters(list: Attendee[], f: Filters): Attendee[] {
  const q = (f.q || "").trim().toLowerCase();
  return list.filter(a => {
    if (q) {
      const hay = `${a.name} ${a.company} ${a.designation} ${a.profession} ${a.category} ${a.chapter_name} ${a.city} ${a.state} ${a.region}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (f.cities?.length && !f.cities.includes(a.city)) return false;
    if (f.states?.length && !f.states.includes(a.state)) return false;
    if (f.regions?.length && !f.regions.includes(a.region)) return false;
    if (f.categories?.length && !f.categories.includes(a.category)) return false;
    if (f.chapters?.length && !f.chapters.includes(a.chapter_name)) return false;
    if (f.is_director && !a.is_director) return false;
    if (f.has_phone && !(a.phones && a.phones.length)) return false;
    if (f.has_email && !a.email) return false;
    return true;
  });
}
