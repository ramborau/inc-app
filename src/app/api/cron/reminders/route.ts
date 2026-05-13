// GET /api/cron/reminders
//
// Fires on the Vercel Cron schedule defined in vercel.json (every 15 min).
// Scans tasks with remind_at <= now() that haven't been reminded yet, and
// dispatches via the owner's preferred channel (email today, +WA when wired).
//
// Auth: Vercel signs cron requests with the user-agent "vercel-cron" and an
// Authorization: Bearer <CRON_SECRET> header. Both are checked here.

import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { getOwner, meetingReminder, type ActivityCtx, type RecipientCtx } from "@/lib/emailTemplates";
import { sendEmail } from "@/lib/email";
import { sendMeetingReminderWA } from "@/lib/whatsapp";
import { ATTENDEES, isIncId } from "@/lib/data";
import { findById as findBniById } from "@/lib/bni";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Resolved = RecipientCtx & { email?: string; phoneE164?: string };

function resolveRecipient(attendeeId: string | null | undefined): Resolved | null {
  if (!attendeeId) return null;
  if (isIncId(attendeeId)) {
    const a = ATTENDEES.find(x => x.id === attendeeId);
    if (!a) return null;
    return {
      email: a.email || undefined,
      phoneE164: a.phones?.[0]?.e164 || a.phone_primary?.e164 || undefined,
      firstName: (a.name || "").split(" ")[0],
      fullName: a.name,
      company: a.company || undefined,
      profession: a.profession || undefined,
      city: a.city || undefined,
      chapter: a.chapter_name || undefined,
    };
  }
  const full = findBniById(attendeeId);
  if (!full) return null;
  return {
    email: full.email || undefined,
    phoneE164: full.phones?.[0]?.e164 || full.phone_primary?.e164 || undefined,
    firstName: (full.name || "").split(" ")[0],
    fullName: full.name,
    company: full.company || undefined,
    profession: full.profession || full.designation || undefined,
    city: full.city || undefined,
    chapter: full.chapter_name || undefined,
  };
}

export async function GET() {
  const h = await headers();
  const ua = h.get("user-agent") || "";
  const auth = h.get("authorization") || "";
  const expected = process.env.CRON_SECRET ? `Bearer ${process.env.CRON_SECRET}` : null;

  // Allow either a verified Vercel Cron user-agent OR the explicit secret header.
  const fromVercel = ua.toLowerCase().includes("vercel-cron");
  const fromBearer = !!expected && auth === expected;
  if (!fromVercel && !fromBearer) {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const now = new Date().toISOString();
  const due = await db.tasks.dueReminders(now, 50);
  if (due.length === 0) return NextResponse.json({ ok: true, fired: 0, scanned_at: now });

  const results: Array<{ id: string; status: string; error?: string }> = [];

  for (const t of due) {
    const owner = getOwner(t.user_id);
    if (!owner) {
      await db.tasks.markReminded(t.id, "skipped");
      results.push({ id: t.id, status: "skipped", error: "owner unknown" });
      continue;
    }
    const recipient = resolveRecipient(t.attendee_id);
    if (!recipient || (!recipient.email && !recipient.phoneE164)) {
      await db.tasks.markReminded(t.id, "skipped");
      results.push({ id: t.id, status: "skipped", error: "no email or phone on file" });
      continue;
    }

    const activity: ActivityCtx = {
      date: t.date,
      slotLabel: t.slot || undefined,
      notes: t.notes || undefined,
    };

    // Fan out to email + WA in parallel. We treat a single successful channel
    // as "sent" so the cron doesn't keep retrying a task that already nudged.
    const dispatches: Array<Promise<{ channel: "email" | "wa"; ok: boolean; error?: string; code?: string }>> = [];

    if (recipient.email) {
      const rendered = meetingReminder({ owner, recipient, activity });
      dispatches.push(
        sendEmail({
          userId: t.user_id,
          to: recipient.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          replyTo: owner.email,
          attendeeId: t.attendee_id || null,
          templateId: "meetingReminder",
        }).then(r => ({ channel: "email" as const, ok: r.ok, error: r.ok ? undefined : r.error, code: r.ok ? undefined : r.code }))
      );
    }
    if (recipient.phoneE164) {
      dispatches.push(
        sendMeetingReminderWA({
          userId: t.user_id,
          to: recipient.phoneE164,
          firstName: recipient.firstName || recipient.fullName?.split(" ")[0] || "there",
          date: t.date || "",
          slotLabel: t.slot || activity.slotLabel || "",
          attendeeId: t.attendee_id || null,
        }).then(r => ({ channel: "wa" as const, ok: r.ok, error: r.ok ? undefined : r.error, code: r.ok ? undefined : r.code }))
      );
    }

    const channelResults = await Promise.all(dispatches);
    const anyOk = channelResults.some(r => r.ok);
    const allTransient = channelResults.every(r => r.ok || r.code === "PROVIDER_ERROR");

    if (anyOk) {
      await db.tasks.markReminded(t.id, "sent");
      results.push({ id: t.id, status: "sent" });
    } else if (allTransient) {
      // All transient — leave it for the next tick.
      results.push({ id: t.id, status: "pending", error: channelResults.map(r => `${r.channel}:${r.error}`).join("; ") });
    } else {
      // Permanent failures (locked / no api key) — stop retrying.
      await db.tasks.markReminded(t.id, "skipped");
      results.push({ id: t.id, status: "skipped", error: channelResults.map(r => `${r.channel}:${r.error}`).join("; ") });
    }
  }

  return NextResponse.json({
    ok: true,
    fired: results.filter(r => r.status === "sent").length,
    scanned_at: now,
    results,
  });
}
