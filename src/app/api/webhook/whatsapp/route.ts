// WhatsApp Cloud API webhook receiver.
//
// GET — Meta verification handshake: returns hub.challenge when the verify token matches.
// POST — Delivery / status events. Maps Meta status → our outbound_log:
//   sent → sent, delivered → delivered, read → read, failed → failed.
//
// Set WABA_VERIFY_TOKEN in Vercel env. Webhook URL on the Meta side:
//   https://<host>/api/webhook/whatsapp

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

export async function GET(req: Request) {
  const u = new URL(req.url);
  const mode = u.searchParams.get("hub.mode");
  const token = u.searchParams.get("hub.verify_token");
  const challenge = u.searchParams.get("hub.challenge");

  // No verify subscription → healthcheck.
  if (!mode) return NextResponse.json({ ok: true, service: "whatsapp-webhook" });

  const expected = process.env.WABA_VERIFY_TOKEN;
  if (!expected) {
    return NextResponse.json({ ok: false, error: "WABA_VERIFY_TOKEN missing" }, { status: 500 });
  }
  if (mode === "subscribe" && token && safeEqualStr(token, expected)) {
    return new Response(challenge || "", { status: 200 });
  }
  return NextResponse.json({ ok: false, error: "Verification failed" }, { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text();
  const h = await headers();

  // Optional: verify Meta's signature (x-hub-signature-256: sha256=...) when WABA_APP_SECRET is set.
  const appSecret = process.env.WABA_APP_SECRET;
  if (appSecret) {
    const sig = h.get("x-hub-signature-256") || "";
    const expected = "sha256=" + createHmac("sha256", appSecret).update(raw).digest("hex");
    if (!safeEqualStr(sig, expected)) {
      return NextResponse.json({ ok: false, error: "Bad signature" }, { status: 401 });
    }
  }

  let event: any;
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ ok: false, error: "Bad JSON" }, { status: 400 }); }

  // Meta payload shape:
  //   { object: "whatsapp_business_account",
  //     entry: [{ id, changes: [{ value: { statuses: [{ id, status, errors? }], messages: [...] } }] }] }
  // We're only interested in `statuses` for outbound tracking.
  const mapStatus: Record<string, string> = {
    sent: "sent",
    delivered: "delivered",
    read: "read",
    failed: "failed",
  };

  const results: Array<{ providerId: string; status: string; ignored?: string }> = [];

  try {
    for (const entry of event?.entry || []) {
      for (const change of entry?.changes || []) {
        const statuses = change?.value?.statuses || [];
        for (const s of statuses) {
          const providerId: string = s?.id || "";
          const metaStatus: string = s?.status || "";
          const mapped = mapStatus[metaStatus] || null;
          if (!providerId || !mapped) {
            results.push({ providerId, status: metaStatus, ignored: "unmapped" });
            continue;
          }
          const errorMsg = metaStatus === "failed"
            ? (s?.errors?.[0]?.title || s?.errors?.[0]?.message || "WA send failed")
            : null;
          const row = await db.outbound.findByProviderId(providerId) as { id: string } | undefined;
          if (!row) {
            results.push({ providerId, status: mapped, ignored: "unknown" });
            continue;
          }
          await db.outbound.updateStatus(row.id, mapped, providerId, errorMsg);
          results.push({ providerId, status: mapped });
        }
      }
    }
  } catch (e: any) {
    console.error("[webhook/whatsapp] processing error", e?.message || e);
  }

  return NextResponse.json({ ok: true, processed: results.length, results });
}
