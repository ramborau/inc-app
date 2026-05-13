import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES, applyFilters } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const limit = Math.min(20, parseInt(url.searchParams.get("limit") || "8", 10));

    if (!q) return NextResponse.json({ contacts: [], tasks: [], meetings: [], scans: [] });

    const contacts = applyFilters(ATTENDEES, { q }).slice(0, limit).map(a => ({
      id: a.id, name: a.name, company: a.company, profession: a.profession,
      chapter_name: a.chapter_name, profile_picture_url: a.profile_picture_url,
    }));

    const allTasks = await db.tasks.all(u.id);
    const tasks = allTasks.filter(t => `${t.title} ${t.notes || ""} ${t.kind}`.toLowerCase().includes(q)).slice(0, limit);

    const allMeetings = await db.meetings.list(u.id);
    const meetings = allMeetings.filter(m => `${m.outcome || ""} ${m.kind || ""} ${(m.notes || "")}`.toLowerCase().includes(q) || (m.attendee_ids || []).some((id: string) => {
      const a = ATTENDEES.find(x => x.id === id);
      return a && `${a.name} ${a.company}`.toLowerCase().includes(q);
    })).slice(0, limit);

    const allScans = await db.scanned.all(u.id);
    const scans = allScans.filter(s => `${s.data?.name || ""} ${s.data?.company || ""}`.toLowerCase().includes(q)).slice(0, limit).map(s => ({
      id: s.id, name: s.data?.name || "", company: s.data?.company || "",
    }));

    return NextResponse.json({ contacts, tasks, meetings, scans });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
