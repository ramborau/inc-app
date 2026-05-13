import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { ATTENDEES, applyFilters, rankAttendees, type Attendee } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Lightweight projection so payload is small.
function project(a: Attendee) {
  return {
    id: a.id,
    name: a.name,
    company: a.company,
    designation: a.designation,
    profession: a.profession,
    category: a.category,
    chapter_name: a.chapter_name,
    city: a.city,
    state: a.state,
    region: a.region,
    profile_picture_url: a.profile_picture_url,
    is_director: a.is_director,
    phones: a.phones?.slice(0, 1) || [],
    phone_primary: a.phone_primary,
    my_business: (a.my_business || "").slice(0, 220),
  };
}

export async function GET(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL(req.url);
    const offset = Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10));
    const limit = Math.min(500, Math.max(20, parseInt(url.searchParams.get("limit") || "300", 10)));
    const q = (url.searchParams.get("q") || "").trim();
    const city = url.searchParams.get("city") || "";
    const category = url.searchParams.get("category") || "";
    const chapter = url.searchParams.get("chapter") || "";
    const view = (url.searchParams.get("view") || "all") as "all" | "top" | "shortlist";

    // Defence in depth: ATTENDEES is already deduped + synth-IDed in lib/data.ts,
    // but if a stray empty-id ever slips through, drop it here so the list
    // can never collapse into a "30 of the same row" render.
    const SAFE = ATTENDEES.filter(a => a.id && a.name);
    const ranked = rankAttendees(SAFE, q, u.about_business || "");
    const tops = ranked.slice(0, 80);
    const topIds = new Set(tops.map(a => a.id));
    let pool: Attendee[];
    if (view === "top") pool = tops;
    else pool = [...tops, ...SAFE.filter(a => !topIds.has(a.id))];

    const filtered = applyFilters(pool, {
      q,
      cities: city ? [city] : [],
      categories: category ? [category] : [],
      chapters: chapter ? [chapter] : [],
    });

    const slice = filtered.slice(offset, offset + limit);
    return NextResponse.json({
      total: filtered.length,
      offset,
      limit,
      attendees: slice.map(project),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
