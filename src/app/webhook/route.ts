// Alias for /api/webhook so the public URL is https://inc-app-nine.vercel.app/webhook
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const u = await readSession();
    const ct = req.headers.get("content-type") || "";
    let payload: any = {};
    if (ct.includes("application/json")) payload = await req.json();
    else payload = { raw: await req.text() };
    await db.webhooks.create({
      id: crypto.randomUUID(),
      user_id: u?.id || null,
      kind: payload?.kind || "image_generation_request",
      payload,
      created_at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ ok: true, hint: "POST JSON or text to log a webhook event." });
}
