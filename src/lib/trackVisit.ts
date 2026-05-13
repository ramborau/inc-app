// Server-side link-visit recorder.
//
// Called from the /bookings, /s/bookings, /v/bookings page server components on
// every render where a valid attendee id was passed in via ?id=. Captures the
// canonical id (after the sanitizer), source, referer, user-agent and IP so the
// owner can see who's actually opened their personalised booking link.
//
// No-ops if rawId can't be resolved to a real INC/BNI attendee.

import { headers } from "next/headers";
import { db } from "@/lib/db";
import { resolveAttendeeId } from "@/lib/attendeeLookup";

const BOT_UA = /\b(bot|crawler|spider|preview|monitor|whatsapp|telegram|googlebot|slackbot|facebookexternalhit|twitterbot)\b/i;

export async function recordBookingVisit(args: { ownerId: string; source: string; rawId: string | undefined | null }) {
  if (!args.rawId) return;
  const resolved = resolveAttendeeId(args.rawId);
  if (!resolved) return;
  try {
    const h = await headers();
    const ua = h.get("user-agent") || "";
    // Skip link-preview unfurlers (WhatsApp / Slack / Twitter fetch the page once
    // before the human even taps it). They'd otherwise inflate visit counts.
    if (BOT_UA.test(ua)) return;
    const referer = h.get("referer") || h.get("referrer") || null;
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
    await db.linkVisits.record({
      id: crypto.randomUUID(),
      owner_id: args.ownerId,
      attendee_id: resolved.id,
      source: args.source,
      referer,
      user_agent: ua || null,
      ip,
    });
  } catch (e) {
    console.error("[trackVisit] failed", e);
  }
}
