import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Touch the DB to confirm it's responsive (and that seeding ran).
    const userCount = (await db.users.all()).length;
    return NextResponse.json({
      ok: true,
      service: "inc-app",
      ts: new Date().toISOString(),
      users: userCount,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "db error";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
