import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ templates: await db.waTemplates.list(u.id) });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const b = await req.json();
    if (!b?.name || !b?.message) return NextResponse.json({ error: "name and message required" }, { status: 400 });
    const id = crypto.randomUUID();
    await db.waTemplates.create({
      id,
      user_id: u.id,
      name: String(b.name).slice(0, 100),
      kind: b.kind === "package" ? "package" : "message",
      message: String(b.message).slice(0, 4000),
      files: Array.isArray(b.files) ? b.files.slice(0, 8) : [],
    });
    return NextResponse.json({ id, ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
