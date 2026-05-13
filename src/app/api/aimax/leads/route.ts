import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { loadIndex, findById, type BniIndexEntry } from "@/lib/bni";
import { ATTENDEES, type Attendee } from "@/lib/data";
import { chatJson } from "@/lib/ai";
import { cityToState } from "@/lib/aimax";
import { userContextBlock } from "@/lib/aiContext";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ---------- Priority zones ----------
// Z1 = Jaipur (city) — highest priority for BotPe
// Z2 = Rajasthan (state) excluding Jaipur
// Z3 = Delhi NCR (Delhi state + Gurgaon city + Greater Noida + Faridabad)
// Z4 = Haryana, Punjab
// Z5 = Gujarat
// Z6 = Uttar Pradesh + rest of north
const ZONE_WEIGHT = { Z1: 60, Z2: 45, Z3: 35, Z4: 25, Z5: 20, Z6: 10 } as const;
type ZoneKey = keyof typeof ZONE_WEIGHT;

const NCR_CITIES = new Set(["gurgaon", "gurugram", "greater noida", "faridabad"]);
const REST_OF_NORTH_STATES = new Set(["Uttar Pradesh", "Uttarakhand", "Himachal Pradesh", "Madhya Pradesh", "Bihar", "Chandigarh", "Jammu and Kashmir"]);

// Business overlap keywords — BotPe targets these professions/categories
const OVERLAP_KEYWORDS = [
  "whatsapp", "marketing", "digital", "retail", "ecommerce", "e-commerce",
  "software", "it ", " it", "tech", "automation", "chatbot", "manufactur",
  "construction", "real estate", "agency", "crm", "saas", "branding", "advertising",
];

function classifyZone(city: string, region: string): { zone: ZoneKey | null; state: string } {
  const c = (city || "").trim().toLowerCase();
  const r = (region || "").trim().toLowerCase();
  // Z1: Jaipur (any variation)
  if (c.startsWith("jaipur") || r.startsWith("jaipur")) return { zone: "Z1", state: "Rajasthan" };
  const state = cityToState(c) || "";
  // Z2: rest of Rajasthan
  if (state === "Rajasthan") return { zone: "Z2", state };
  // Z3: Delhi NCR
  if (state === "Delhi") return { zone: "Z3", state };
  if (NCR_CITIES.has(c)) return { zone: "Z3", state };
  // Z4: Haryana, Punjab
  if (state === "Haryana" || state === "Punjab") return { zone: "Z4", state };
  // Z5: Gujarat
  if (state === "Gujarat") return { zone: "Z5", state };
  // Z6: UP + rest of north
  if (state === "Uttar Pradesh" || REST_OF_NORTH_STATES.has(state)) return { zone: "Z6", state };
  return { zone: null, state };
}

function overlapBonus(blob: string): number {
  const s = (blob || "").toLowerCase();
  let hits = 0;
  for (const kw of OVERLAP_KEYWORDS) {
    if (s.includes(kw)) {
      hits++;
      if (hits >= 2) break;
    }
  }
  return hits * 15; // cap +30
}

function tokenSet(s: string): Set<string> {
  return new Set((s || "").toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length >= 4));
}

function tokenIntersection(a: string, b: string): number {
  const A = tokenSet(a);
  const B = tokenSet(b);
  let n = 0;
  for (const t of A) if (B.has(t)) n++;
  return n;
}

// ---------- INC delegate maps (built once per request) ----------
type IncRef = {
  id: string;
  name: string;
  profile_picture_url: string;
  chapter_name: string;
  city: string;
  phone_primary?: any;
};

function buildIncMaps() {
  const byChapter = new Map<string, Attendee>();
  const byCity = new Map<string, Attendee>();
  const byState = new Map<string, Attendee>();
  for (const a of ATTENDEES) {
    const ch = (a.chapter_name || "").toLowerCase().trim();
    if (ch && !byChapter.has(ch)) byChapter.set(ch, a);
    const ci = (a.city || a.region || "").toLowerCase().trim();
    if (ci && !byCity.has(ci)) byCity.set(ci, a);
    const st = (a.state || "").trim();
    if (st && !byState.has(st)) byState.set(st, a);
  }
  return { byChapter, byCity, byState };
}

function attRef(a: Attendee): IncRef {
  return {
    id: a.id,
    name: a.name,
    profile_picture_url: a.profile_picture_url,
    chapter_name: a.chapter_name,
    city: a.city || a.region || "",
    phone_primary: a.phone_primary,
  };
}

type IntroPath =
  | { kind: "same_chapter"; inc: IncRef }
  | { kind: "same_city"; inc: IncRef }
  | { kind: "same_state"; inc: IncRef }
  | { kind: "direct" }
  | { kind: "cold" };

function resolveIntroPath(
  cand: BniIndexEntry,
  zone: ZoneKey | null,
  state: string,
  inc: ReturnType<typeof buildIncMaps>,
): IntroPath {
  const ch = (cand.ch || "").toLowerCase().trim();
  if (ch && inc.byChapter.has(ch)) {
    return { kind: "same_chapter", inc: attRef(inc.byChapter.get(ch)!) };
  }
  const ci = (cand.ci || cand.rg || "").toLowerCase().trim();
  if (ci && inc.byCity.has(ci)) {
    return { kind: "same_city", inc: attRef(inc.byCity.get(ci)!) };
  }
  if (zone === "Z1") return { kind: "direct" };
  if (state && inc.byState.has(state)) {
    return { kind: "same_state", inc: attRef(inc.byState.get(state)!) };
  }
  return { kind: "cold" };
}

function determWhy(p: BniIndexEntry, zone: ZoneKey | null, intro: IntroPath, hasOverlap: boolean): string {
  const bits: string[] = [];
  if (zone === "Z1") bits.push("Based in Jaipur — top BotPe priority.");
  else if (zone === "Z2") bits.push("Within Rajasthan — close to home base.");
  else if (zone === "Z3") bits.push("Delhi NCR prospect — strong tier-1 reach.");
  else if (zone === "Z4") bits.push("Haryana / Punjab belt — north-belt push.");
  else if (zone === "Z5") bits.push("Gujarat industrial belt — manufacturing heavy.");
  else if (zone === "Z6") bits.push("North India — within outreach radius.");
  if (intro.kind === "same_chapter") bits.push(`Warm intro via ${intro.inc.name} (same chapter).`);
  else if (intro.kind === "same_city") bits.push(`Soft intro via ${intro.inc.name} (same city).`);
  else if (intro.kind === "same_state") bits.push(`State-mate ${intro.inc.name} can refer.`);
  if (hasOverlap) bits.push("Profession overlaps with WhatsApp / automation / digital stack.");
  if (p.dir) bits.push("Director — decision-maker access.");
  return bits.join(" ") || "Geographic fit within the target outreach belt.";
}

type ScoredCand = {
  cand: BniIndexEntry;
  state: string;
  zone: ZoneKey;
  score: number;
  intro_path: IntroPath;
  why: string;
};

export async function POST(req: Request) {
  const u = await readSession();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const limit = Math.min(80, Math.max(20, Number(body?.limit) || 60));
  const goal = (body?.goal || "").toString().trim();
  const about = (u.about_business || "").toString().trim();

  const idx = loadIndex();
  const inc = buildIncMaps();

  // Step 1: bucket by zone, classify, then cap at 800.
  const buckets: Record<ZoneKey, { cand: BniIndexEntry; state: string; zone: ZoneKey }[]> = {
    Z1: [], Z2: [], Z3: [], Z4: [], Z5: [], Z6: [],
  };
  for (const r of idx) {
    const { zone, state } = classifyZone(r.ci, r.rg);
    if (!zone) continue;
    buckets[zone].push({ cand: r, state, zone });
  }
  // Take in priority order until pool reaches cap = 800.
  const POOL_CAP = 800;
  const ZONES_ORDER: ZoneKey[] = ["Z1", "Z2", "Z3", "Z4", "Z5", "Z6"];
  // Allocate quotas: Z1 unlimited (up to 250), then fill rest by order.
  const ZONE_LIMITS: Record<ZoneKey, number> = { Z1: 250, Z2: 200, Z3: 200, Z4: 120, Z5: 120, Z6: 120 };
  const candidates: { cand: BniIndexEntry; state: string; zone: ZoneKey }[] = [];
  for (const z of ZONES_ORDER) {
    if (candidates.length >= POOL_CAP) break;
    const slice = buckets[z].slice(0, ZONE_LIMITS[z]);
    for (const c of slice) {
      if (candidates.length >= POOL_CAP) break;
      candidates.push(c);
    }
  }

  // Step 2: score every candidate deterministically (0..100).
  const haystack = `${goal}`;
  const scored: ScoredCand[] = candidates.map(({ cand, state, zone }) => {
    let s: number = ZONE_WEIGHT[zone];
    const blob = `${cand.pr || ""} ${cand.co || ""}`;
    const overlap = overlapBonus(blob);
    s += overlap;
    if (cand.dir) s += 5;
    if (cand.ph) s += 5;
    if (haystack && tokenIntersection(cand.pr || "", haystack) >= 1) s += 5;
    const intro_path = resolveIntroPath(cand, zone, state, inc);
    if (intro_path.kind === "same_chapter") s += 10;
    else if (intro_path.kind === "same_city") s += 5;
    else if (intro_path.kind === "same_state") s += 2;
    if (s > 100) s = 100;
    if (s < 5) s = 5;
    const why = determWhy(cand, zone, intro_path, overlap > 0);
    return { cand, state, zone, score: s, intro_path, why };
  });

  // Step 3: sort desc, take top `limit` (default 60).
  scored.sort((a, b) => b.score - a.score);
  let top = scored.slice(0, limit);

  // Step 4: optional AI polish (Gemini re-rank top set, keep IDs).
  let usedAi = false;
  if (process.env.OPENROUTER_API_KEY && goal) {
    try {
      const compact = top.map(t => ({
        id: t.cand.id,
        name: t.cand.name,
        company: t.cand.co,
        profession: t.cand.pr,
        chapter: t.cand.ch,
        city: t.cand.ci,
        state: t.state,
        zone: t.zone,
        score: t.score,
        intro: t.intro_path.kind,
      }));
      const userBlock = await userContextBlock();
      const sys = `${userBlock ? userBlock + "\n\n" : ""}You're a B2B lead-quality ranker. Re-order this JSON by relevance to the founder's goal. Return JSON \`[{"id":"...","why":"<one tight line>"}]\`. Keep the same set of IDs — do not invent or drop any. Output JSON only, no fences.`;
      const userPrompt = `FOUNDER GOAL: ${goal}\nFOUNDER ABOUT: ${about || "(none)"}\nLEADS:\n${JSON.stringify(compact)}`;
      const reply = await chatJson(
        [
          { role: "system", content: sys },
          { role: "user", content: userPrompt },
        ],
        { temperature: 0.3, max_tokens: 2000 },
      );
      const cleaned = reply.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed) && parsed.length) {
        const orderMap = new Map<string, { rank: number; why?: string }>();
        for (let i = 0; i < parsed.length; i++) {
          const id = String(parsed[i]?.id || "");
          if (id) orderMap.set(id, { rank: i, why: typeof parsed[i]?.why === "string" ? parsed[i].why.slice(0, 220) : undefined });
        }
        top = [...top].sort((a, b) => {
          const ra = orderMap.get(a.cand.id)?.rank ?? 9999;
          const rb = orderMap.get(b.cand.id)?.rank ?? 9999;
          return ra - rb;
        }).map(t => {
          const ai = orderMap.get(t.cand.id);
          if (ai?.why) return { ...t, why: ai.why };
          return t;
        });
        usedAi = true;
      }
    } catch (e) {
      // fall through with deterministic ordering
    }
  }

  // Step 5: enrich with phone numbers (only for top set).
  const phoneById = new Map<string, string>();
  for (const t of top) {
    if (!t.cand.ph) continue;
    try {
      const profile = findById(t.cand.id);
      const e164 = profile?.phone_primary?.e164 || profile?.phones?.[0]?.e164 || "";
      if (e164) phoneById.set(t.cand.id, String(e164));
    } catch { /* skip */ }
  }
  // Also resolve the INC delegate phone for warm intros (best-effort).
  for (const t of top) {
    if (t.intro_path.kind === "same_chapter" || t.intro_path.kind === "same_city" || t.intro_path.kind === "same_state") {
      const e164 = t.intro_path.inc.phone_primary?.e164 || "";
      if (e164) {
        // attach to the inc ref via a cloned object so the client can use it.
        (t.intro_path as any).inc = { ...t.intro_path.inc, phone_e164: e164 };
      }
    }
  }

  // Step 6: group into jaipur / nearby_warm_intro / rest.
  const jaipurGroup: any[] = [];
  const warmGroup: any[] = [];
  const restGroup: any[] = [];
  for (const t of top) {
    const kind = t.intro_path.kind;
    const incRef = (kind === "same_chapter" || kind === "same_city" || kind === "same_state") ? (t.intro_path as any).inc : undefined;
    const card = {
      id: t.cand.id,
      name: t.cand.name,
      company: t.cand.co,
      profession: t.cand.pr,
      category: t.cand.pr, // index has no separate category — re-use profession
      chapter_name: t.cand.ch,
      chapter_slug: t.cand.cs,
      city: t.cand.ci,
      state: t.state,
      region: t.cand.rg,
      profile_picture_url: t.cand.img,
      is_director: !!t.cand.dir,
      has_phone: !!t.cand.ph,
      phone_e164: phoneById.get(t.cand.id) || "",
      score: t.score,
      why: t.why,
      intro_path: incRef ? { kind, inc: incRef } : { kind },
      zone: t.zone,
      group: t.zone === "Z1" ? "jaipur" : ((kind === "same_chapter" || kind === "same_city") ? "nearby_warm_intro" : "rest"),
    };
    if (card.group === "jaipur") jaipurGroup.push(card);
    else if (card.group === "nearby_warm_intro") warmGroup.push(card);
    else restGroup.push(card);
  }

  const leads = [...jaipurGroup, ...warmGroup, ...restGroup];

  return NextResponse.json({
    totals: {
      pool_size: candidates.length,
      jaipur_count: jaipurGroup.length,
      nearby_warm_count: warmGroup.length,
      total_returned: leads.length,
    },
    leads,
    used_ai: usedAi,
    user: { about },
  });
}
