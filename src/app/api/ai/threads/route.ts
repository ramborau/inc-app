import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ threads: await db.threads.all(u.id) });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const b = await req.json();
    const t = {
      id: crypto.randomUUID(),
      user_id: u.id,
      title: (b.title || "New chat").slice(0, 80),
      messages: [],
      created_at: new Date().toISOString(),
    };
    await db.threads.upsert(t);
    return NextResponse.json({ thread: t });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
