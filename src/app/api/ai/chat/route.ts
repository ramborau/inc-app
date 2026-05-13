import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES, rankAttendees, type Attendee } from "@/lib/data";
import { chatJson, SYS_NETWORKING } from "@/lib/ai";
import { getUserMeta } from "@/lib/userMeta";
import { userContextBlock } from "@/lib/aiContext";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Suggestion = { name: string; role?: "CUSTOMER" | "SOURCE" | "BOTH"; why?: string; opener?: string };

function extractSuggestions(text: string): Suggestion[] {
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  // Split by numbered items
  const blocks = text.split(/(?=^\s*\d+\.\s)/m);
  for (const block of blocks) {
    const headerMatch = block.match(/^\s*\d+\.\s*\*\*([^*]+)\*\*/) || block.match(/^\s*\d+\.\s*([A-Z][\p{L}\s.\-]{2,}?)\s*[—–-]/u);
    if (!headerMatch) continue;
    const name = headerMatch[1].trim().replace(/[—–-].*$/, "").trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const roleMatch = block.match(/Role:\s*(CUSTOMER|SOURCE|BOTH)/i);
    const whyMatch = block.match(/Why:\s*(.+?)(?:\n|$)/i);
    const openerMatch = block.match(/Opener:\s*([\s\S]+?)(?:\n\s*\n|$)/i);
    out.push({
      name,
      role: roleMatch ? (roleMatch[1].toUpperCase() as any) : undefined,
      why: whyMatch ? whyMatch[1].trim() : undefined,
      opener: openerMatch ? openerMatch[1].trim() : undefined,
    });
  }
  return out;
}

function findAttendeeByName(name: string, candidates: Attendee[]): Attendee | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const target = norm(name);
  // exact normalized
  let hit = candidates.find(a => norm(a.name) === target);
  if (hit) return hit;
  // contains
  hit = candidates.find(a => norm(a.name).includes(target) || target.includes(norm(a.name)));
  return hit || null;
}

export async function POST(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { threadId, message } = await req.json();

    const thread = await db.threads.get(u.id, threadId);
    if (!thread) return NextResponse.json({ error: "Thread not found" }, { status: 404 });

    const isDirectorQuery = /\bdirector(s)?\b/i.test(message);
    const meta = getUserMeta(u.id);
    let pool: Attendee[] = ATTENDEES;
    if (isDirectorQuery) {
      pool = ATTENDEES.filter(a => a.is_director);
      // Rank: same state first, then same region, then everyone else; within each by business overlap.
      const sameState = pool.filter(a => (a.state || "").toLowerCase() === (meta.state || "").toLowerCase());
      const sameRegion = pool.filter(a => (a.region || "").toLowerCase() === (meta.region || "").toLowerCase() && !sameState.includes(a));
      const others = pool.filter(a => !sameState.includes(a) && !sameRegion.includes(a));
      const rankedSame = rankAttendees(sameState, "", u.about_business || "");
      const rankedRegion = rankAttendees(sameRegion, "", u.about_business || "");
      const rankedOthers = rankAttendees(others, "", u.about_business || "");
      pool = [
        ...(rankedSame.length ? rankedSame : sameState),
        ...(rankedRegion.length ? rankedRegion : sameRegion),
        ...(rankedOthers.length ? rankedOthers : others),
      ];
    }
    const ranked = isDirectorQuery ? pool : rankAttendees(ATTENDEES, message, u.about_business || "");
    const candidates = (ranked.length ? ranked : ATTENDEES).slice(0, 80);

    const compact = candidates.map(a => ({
      name: a.name,
      company: a.company || "",
      designation: a.designation || "",
      profession: a.profession || "",
      category: a.category || "",
      chapter: a.chapter_name || "",
      city: a.city || "",
      state: a.state || "",
      director: a.is_director ? "yes" : "",
      ideal_referral: (a.ideal_referral || "").slice(0, 220),
      ideal_referral_partner: (a.ideal_referral_partner || "").slice(0, 180),
      top_product: (a.top_product || "").slice(0, 160),
      my_business: (a.my_business || "").slice(0, 220),
    }));

    const directorNote = isDirectorQuery
      ? `\nDIRECTOR INTENT DETECTED. The word "director" here means BNI Director (a chapter/region governance role inside BNI), NOT a corporate director title. The candidates list below has already been filtered to BNI Directors only and ranked by location proximity to the user (state: ${meta.state || ""}, region: ${meta.region || ""}). Recommend Directors from the same state first; explicitly mention how proximity helps the user.`
      : "";
    const userBlock = await userContextBlock();
    const sys = `${SYS_NETWORKING}${directorNote}

${userBlock || `USER PROFILE
- Name: ${u.first_name || ""}
- State / Region: ${meta.state || ""} / ${meta.region || ""}
- About: ${u.about_business || "(not provided)"}`}

DIRECTORY (you must pick names ONLY from this list):
${JSON.stringify(compact)}`;

    thread.messages.push({ role: "user", content: message, ts: Date.now() });
    let assistantContent = "";
    try {
      assistantContent = await chatJson([
        { role: "system", content: sys },
        ...thread.messages.slice(-8).map(m => ({ role: m.role as any, content: m.content })),
      ], { temperature: 0.45, max_tokens: 1100 });
    } catch (e: any) {
      assistantContent = `AI error: ${e?.message || e}`;
    }

    // Extract matched contacts + structured metadata from assistant's reply
    const sugs = extractSuggestions(assistantContent);
    const matched: Attendee[] = [];
    const matchedMeta: Record<string, { role?: string; why?: string; opener?: string }> = {};
    const seen = new Set<string>();
    for (const s of sugs) {
      const a = findAttendeeByName(s.name, candidates) || findAttendeeByName(s.name, ATTENDEES);
      if (a && !seen.has(a.id)) {
        matched.push(a);
        seen.add(a.id);
        matchedMeta[a.id] = { role: s.role, why: s.why, opener: s.opener };
      }
    }
    const message_ts = Date.now();
    thread.messages.push({
      role: "assistant",
      content: assistantContent,
      ts: message_ts,
      matched_contact_ids: matched.map(m => m.id),
      matched_meta: matchedMeta,
    } as any);
    if (thread.title === "New chat" || !thread.title) thread.title = message.slice(0, 60);
    await db.threads.upsert(thread);
    return NextResponse.json({ thread, matched });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
