import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Returns past meetings the current user has had with someone in the same chapter
// or with a similar profession/business as the candidate attendee_id(s).
export async function GET(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL(req.url);
    const ids = (url.searchParams.get("attendee_ids") || url.searchParams.get("attendee_id") || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!ids.length) return NextResponse.json({ same_chapter: [], similar_business: [] });

    const targets = ids.map(id => ATTENDEES.find(a => a.id === id)).filter(Boolean) as Array<typeof ATTENDEES[number]>;
    const targetChapters = new Set(targets.map(t => (t.chapter_name || "").toLowerCase()).filter(Boolean));
    const targetBlob = targets.map(t => `${t.profession} ${t.category} ${t.my_business} ${t.top_product}`.toLowerCase()).join(" ");
    const targetTokens = new Set(targetBlob.split(/[^a-z0-9]+/).filter(t => t.length >= 4));

    const myMeetings = await db.meetings.list(u.id);
    const sameChapter: any[] = [];
    const similar: any[] = [];

    for (const m of myMeetings) {
      const meetingAtts = (m.attendee_ids || []).map((id: string) => ATTENDEES.find(a => a.id === id)).filter(Boolean) as Array<typeof ATTENDEES[number]>;
      let chapterHit: string | null = null;
      let similarHit = false;
      let similarOverlap = 0;
      for (const a of meetingAtts) {
        if (a.chapter_name && targetChapters.has(a.chapter_name.toLowerCase())) chapterHit = a.chapter_name;
        const blob = `${a.profession} ${a.category} ${a.my_business} ${a.top_product}`.toLowerCase();
        const toks = new Set(blob.split(/[^a-z0-9]+/).filter(t => t.length >= 4));
        let overlap = 0;
        toks.forEach(t => { if (targetTokens.has(t)) overlap++; });
        if (overlap >= 3) { similarHit = true; similarOverlap = Math.max(similarOverlap, overlap); }
      }
      const summary = {
        id: m.id,
        outcome: m.outcome,
        total_score: m.total_score,
        kind: m.kind,
        tags: m.tags,
        created_at: m.created_at,
        names: meetingAtts.map(a => a.name),
        chapters: Array.from(new Set(meetingAtts.map(a => a.chapter_name).filter(Boolean))),
      };
      if (chapterHit) sameChapter.push({ ...summary, matched_chapter: chapterHit });
      else if (similarHit) similar.push({ ...summary, similar_overlap: similarOverlap });
    }

    similar.sort((a, b) => b.similar_overlap - a.similar_overlap);

    return NextResponse.json({
      same_chapter: sameChapter.slice(0, 5),
      similar_business: similar.slice(0, 5),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
