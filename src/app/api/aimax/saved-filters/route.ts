import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const u = await readSession();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ items: await db.savedFilters.list(u.id) });
}

export async function POST(req: Request) {
  const u = await readSession();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = (body?.name || "").trim() || `Saved filter ${new Date().toLocaleString()}`;
  const filters = body?.filters || {};
  const row = {
    id: randomUUID(),
    user_id: u.id,
    name,
    filters,
    created_at: new Date().toISOString(),
  };
  await db.savedFilters.create(row);
  return NextResponse.json({ ok: true, saved: row });
}

export async function DELETE(req: Request) {
  const u = await readSession();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await db.savedFilters.remove(u.id, id);
  return NextResponse.json({ ok: true });
}
