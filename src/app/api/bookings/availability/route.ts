import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { OWNERS } from "@/lib/owners";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_OWNER_IDS: Set<string> = new Set(Object.values(OWNERS).map((o) => o.id));

// PUBLIC — no auth required.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const owner_id = (url.searchParams.get("owner_id") || "").trim();
  const date = (url.searchParams.get("date") || "").trim();

  if (!VALID_OWNER_IDS.has(owner_id)) {
    return NextResponse.json({ error: "Invalid owner_id" }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "date must be yyyy-MM-dd" }, { status: 400 });
  }

  const rows = (await db.bookings.list(owner_id, date)).filter((b) => b.status !== "cancelled");
  const booked = rows.map((b) => b.slot);
  return NextResponse.json({ booked });
}
