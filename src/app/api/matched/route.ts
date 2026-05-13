import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { ATTENDEES, rankAttendees } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL(req.url);
    const limit = Math.min(50, parseInt(url.searchParams.get("limit") || "20", 10));
    const ranked = rankAttendees(ATTENDEES, "", u.about_business || "").slice(0, limit);
    return NextResponse.json({ attendees: ranked });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
