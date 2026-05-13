import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { ATTENDEES } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL(req.url);
    const ids = (url.searchParams.get("ids") || "").split(",").map(s => s.trim()).filter(Boolean);
    if (ids.length === 0) return NextResponse.json({ attendees: [] });
    const map = new Map(ATTENDEES.map(a => [a.id, a]));
    const found = ids.map(id => map.get(id)).filter(Boolean);
    return NextResponse.json({ attendees: found });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
