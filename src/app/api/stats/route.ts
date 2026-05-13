import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const users = await db.users.all();
    const all = await db.events.countsByUserAndKind();
    const map: Record<string, Record<string, number>> = {};
    for (const r of all) {
      if (!map[r.user_id]) map[r.user_id] = {};
      map[r.user_id][r.kind] = r.c;
    }

    const teams = users.map(usr => ({
      id: usr.id,
      name: (usr.first_name || "").trim() || usr.email,
      counts: map[usr.id] || {},
    }));

    return NextResponse.json({
      me: { id: u.id, counts: await db.events.countsByKind(u.id) },
      teams,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
