import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { ATTENDEES, applyFilters } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim();
    const limit = Math.min(20, parseInt(url.searchParams.get("limit") || "10", 10));
    const filtered = applyFilters(ATTENDEES, { q });
    return NextResponse.json({ attendees: filtered.slice(0, limit) });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
