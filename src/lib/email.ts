// Email send via Resend REST API (no SDK dependency).
//
// Set RESEND_API_KEY in Vercel env to enable real sends. If the key is missing
// we no-op + log so dev/preview deploys don't crash and we can build the UI flow
// before the prod email account is wired up.
//
// Outbound is gated by canSendOutbound() — currently Rahul-only.

import { db } from "./db";
import { canSendOutbound } from "./outboundAccess";

const RESEND_API = "https://api.resend.com";

export type SendArgs = {
  /** The signed-in user id (the *owner* doing the send, not the recipient). */
  userId: string;
  /** Recipient email address(es). */
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  /** "from" address. Must be a verified domain in Resend. */
  from?: string;
  /** Reply-To, useful so replies go to the owner's personal address. */
  replyTo?: string;
  /** Optional attendee id for the outbound_log linkage. */
  attendeeId?: string | null;
  /** Template name (thankYou / meetingReminder / bookingConfirmation / followUpNudge / referralIntro). */
  templateId?: string;
};

export type SendResult =
  | { ok: true; providerId: string; logId: string }
  | { ok: false; error: string; code: "OUTBOUND_LOCKED" | "NO_API_KEY" | "PROVIDER_ERROR" | "BAD_INPUT"; logId?: string };

const DEFAULT_FROM = process.env.RESEND_FROM || "BotPe INC <noreply@botpe.com>";

function newId(): string {
  return "ob_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export async function sendEmail(args: SendArgs): Promise<SendResult> {
  if (!canSendOutbound(args.userId)) {
    return { ok: false, error: "Outbound is locked for this account.", code: "OUTBOUND_LOCKED" };
  }

  const originalTo = Array.isArray(args.to) ? args.to : [args.to];
  if (originalTo.length === 0 || !originalTo[0]) {
    return { ok: false, error: "No recipient", code: "BAD_INPUT" };
  }

  // Test-mode redirect: when RESEND_TEST_OVERRIDE is set, all outbound is
  // funneled to that address so we don't spam real attendees during QA.
  // The original recipient is preserved in the subject + log payload + X-Original-To header.
  const override = process.env.RESEND_TEST_OVERRIDE;
  const to = override ? [override] : originalTo;
  const effectiveSubject = override ? `[test → ${originalTo.join(",")}] ${args.subject}` : args.subject;

  const logId = newId();
  // Insert as queued so we can correlate webhooks even before the API call returns.
  await db.outbound.log({
    id: logId,
    user_id: args.userId,
    attendee_id: args.attendeeId ?? null,
    channel: "email",
    template_id: args.templateId ?? null,
    recipient: originalTo.join(","),
    subject: args.subject,
    status: "queued",
    payload: {
      from: args.from || DEFAULT_FROM,
      replyTo: args.replyTo,
      ...(override ? { test_override_to: override, original_to: originalTo } : {}),
    },
  });

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    // No API key — keep the log row, mark failed-skipped so we know it would have sent.
    await db.outbound.updateStatus(logId, "skipped", null, "RESEND_API_KEY missing");
    console.warn("[email] RESEND_API_KEY missing — pretending to send", { logId, subject: args.subject });
    return { ok: false, error: "Email provider not configured.", code: "NO_API_KEY", logId };
  }

  try {
    const res = await fetch(`${RESEND_API}/emails`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: args.from || DEFAULT_FROM,
        to,
        subject: effectiveSubject,
        html: args.html,
        text: args.text,
        reply_to: args.replyTo,
        ...(override ? { headers: { "X-Original-To": originalTo.join(",") } } : {}),
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = body?.message || body?.name || `HTTP ${res.status}`;
      await db.outbound.updateStatus(logId, "failed", null, errMsg);
      return { ok: false, error: errMsg, code: "PROVIDER_ERROR", logId };
    }
    const providerId: string = body?.id || "";
    await db.outbound.updateStatus(logId, "sent", providerId, null);
    return { ok: true, providerId, logId };
  } catch (e: any) {
    const msg = e?.message || String(e);
    await db.outbound.updateStatus(logId, "failed", null, msg);
    return { ok: false, error: msg, code: "PROVIDER_ERROR", logId };
  }
}
