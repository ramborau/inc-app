import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ images: await db.images.list(u.id) });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const b = await req.json();
    const id = crypto.randomUUID();
    await db.images.create({
      id,
      user_id: u.id,
      kind: b?.kind || "selfie",
      data_url: b?.data_url || null,
      url: b?.url || null,
      attendee_id: b?.attendee_id || null,
      caption: b?.caption || null,
      created_at: new Date().toISOString(),
    });
    await db.events.log({ user_id: u.id, kind: b?.kind === "selfie" ? "selfie" : "image_generated", attendee_id: b?.attendee_id });
    return NextResponse.json({ ok: true, id });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    await db.images.remove(u.id, id);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
