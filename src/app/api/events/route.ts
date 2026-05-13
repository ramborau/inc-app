import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const kind = String(body?.kind || "").trim();
    if (!kind) return NextResponse.json({ error: "kind required" }, { status: 400 });
    await db.events.log({
      user_id: u.id,
      kind,
      attendee_id: body?.attendee_id || null,
      meta: body?.meta || {},
    });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
