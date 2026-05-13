// POST /api/webhook/resend
//
// Resend posts delivery events here: email.sent | email.delivered | email.bounced |
// email.complained | email.opened | email.clicked. We update outbound_log so the
// per-attendee history reflects the real lifecycle.
//
// Set RESEND_WEBHOOK_SECRET in Vercel env. Resend signs each request with a
// `resend-signature` header — we verify it here.

import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeEqualStr(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

export async function POST(req: Request) {
  const raw = await req.text();
  const h = await headers();

  const secret = process.env.RESEND_WEBHOOK_SECRET;
  const sig = h.get("svix-signature") || h.get("resend-signature") || "";

  if (secret) {
    // Resend webhooks ship via Svix — header is base64 HMAC of the payload.
    const expected = createHmac("sha256", secret).update(raw).digest("base64");
    if (!safeEqualStr(sig.replace(/^v\d=/, "").trim(), expected)) {
      return NextResponse.json({ ok: false, error: "Bad signature" }, { status: 401 });
    }
  } else {
    console.warn("[webhook/resend] no RESEND_WEBHOOK_SECRET set — accepting unsigned event");
  }

  let event: any;
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ ok: false, error: "Bad JSON" }, { status: 400 }); }

  const type: string = event?.type || "";
  const providerId: string = event?.data?.email_id || event?.data?.id || "";
  if (!providerId) return NextResponse.json({ ok: true, ignored: "no provider id" });

  // Map Resend event types to our internal outbound_log statuses.
  const mapStatus: Record<string, string> = {
    "email.sent":       "sent",
    "email.delivered":  "delivered",
    "email.bounced":    "bounced",
    "email.complained": "bounced",
    "email.opened":     "read",
    "email.clicked":    "read",
    "email.delivery_delayed": "queued",
    "email.failed":     "failed",
  };
  const status = mapStatus[type] || null;
  if (!status) return NextResponse.json({ ok: true, ignored: type });

  const errorMsg = type === "email.bounced" || type === "email.complained" || type === "email.failed"
    ? (event?.data?.bounce?.message || event?.data?.reason || type)
    : null;

  const row = await db.outbound.findByProviderId(providerId) as { id: string } | undefined;
  if (!row) {
    return NextResponse.json({ ok: true, ignored: "unknown provider id", providerId });
  }
  await db.outbound.updateStatus(row.id, status, providerId, errorMsg);
  return NextResponse.json({ ok: true, status });
}

// Allow GET for healthcheck.
export async function GET() {
  return NextResponse.json({ ok: true, service: "resend-webhook" });
}
