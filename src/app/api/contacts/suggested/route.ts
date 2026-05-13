import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Returns "already met" + "favorited" contacts for the meeting picker.
export async function GET() {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const meetings = await db.meetings.list(u.id);
    const metIds = new Set<string>();
    for (const m of meetings) for (const id of (m.attendee_ids || [])) metIds.add(id);
    const met = Array.from(metIds).map(id => ATTENDEES.find(a => a.id === id)).filter(Boolean) as any[];

    const favIds = await db.shortlist.list(u.id);
    const favSet = new Set(favIds);
    const fav = favIds.map(id => ATTENDEES.find(a => a.id === id)).filter(Boolean) as any[];

    function pick(a: any) {
      return {
        id: a.id, name: a.name, company: a.company, profession: a.profession,
        chapter_name: a.chapter_name, profile_picture_url: a.profile_picture_url,
        phones: a.phones?.slice(0, 1) || [],
        phone_primary: a.phone_primary,
      };
    }

    return NextResponse.json({
      met:       met.map(pick).slice(0, 24),
      favorited: fav.map(pick).slice(0, 24),
      met_ids: Array.from(metIds),
      fav_ids: favIds,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
