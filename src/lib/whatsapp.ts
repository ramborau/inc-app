// WhatsApp Cloud API send (via BotPe CRM gateway).
//
// Gateway pattern from product owner:
//   POST {WABA_API_URL}/{WABA_PHONE_NUMBER_ID}/messages
//   Authorization: Bearer ${WABA_TOKEN}
//
// We only support template sends right now — that's the only message type that
// can be initiated outside the 24h customer-care window.
//
// Outbound is gated by canSendOutbound() — currently Rahul-only.

import { db } from "./db";
import { canSendOutbound } from "./outboundAccess";

export type WaSendArgs = {
  /** The signed-in user id (the *sender*, not the recipient). */
  userId: string;
  /** Recipient phone in E.164 (with leading +). */
  to: string;
  /** Approved template name in the WABA. */
  templateName: string;
  /** Ordered body component text parameters (no header / button params here yet). */
  bodyParams: string[];
  /** BCP-47 language tag for the template. Defaults to "en". */
  languageCode?: string;
  /** Optional attendee linkage so the outbound history shows up per-contact. */
  attendeeId?: string | null;
};

export type WaSendResult =
  | { ok: true; providerId: string; logId: string }
  | { ok: false; error: string; code: "OUTBOUND_LOCKED" | "NO_API_KEY" | "PROVIDER_ERROR" | "BAD_INPUT"; logId?: string };

const DEFAULT_API_URL = "https://crm.botpe.in/api/meta/v23.0";
const DEFAULT_PHONE_NUMBER_ID = "399808179880352";

function newId(): string {
  return "wa_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function buildEndpoint(): string {
  const base = (process.env.WABA_API_URL || DEFAULT_API_URL).replace(/\/$/, "");
  const pnid = process.env.WABA_PHONE_NUMBER_ID || DEFAULT_PHONE_NUMBER_ID;
  return `${base}/${pnid}/messages`;
}

/** Strip leading "+" and any whitespace — Cloud API wants raw digits. */
function normaliseTo(raw: string): string {
  return (raw || "").replace(/[\s+\-()]/g, "");
}

export async function sendWhatsAppTemplate(args: WaSendArgs): Promise<WaSendResult> {
  if (!canSendOutbound(args.userId)) {
    return { ok: false, error: "WhatsApp send is locked for this account.", code: "OUTBOUND_LOCKED" };
  }
  const to = normaliseTo(args.to);
  if (!to || to.length < 8) {
    return { ok: false, error: "Recipient phone missing or invalid.", code: "BAD_INPUT" };
  }
  if (!args.templateName) {
    return { ok: false, error: "Template name required.", code: "BAD_INPUT" };
  }

  const logId = newId();
  // Persist a queued row before the network call so the webhook can correlate
  // even if our process dies between send and response.
  await db.outbound.log({
    id: logId,
    user_id: args.userId,
    attendee_id: args.attendeeId ?? null,
    channel: "whatsapp",
    template_id: args.templateName,
    recipient: to,
    subject: `WA template · ${args.templateName}`,
    status: "queued",
    payload: { bodyParams: args.bodyParams, languageCode: args.languageCode || "en" },
  });

  const token = process.env.WABA_TOKEN;
  if (!token) {
    await db.outbound.updateStatus(logId, "skipped", null, "WABA_TOKEN missing");
    console.warn("[wa] WABA_TOKEN missing — pretending to send", { logId, templateName: args.templateName });
    return { ok: false, error: "WhatsApp provider not configured.", code: "NO_API_KEY", logId };
  }

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: {
      language: { policy: "deterministic", code: args.languageCode || "en" },
      name: args.templateName,
      components: [
        {
          type: "body",
          parameters: args.bodyParams.map(text => ({ type: "text", text: String(text ?? "") })),
        },
      ],
    },
  };

  try {
    const res = await fetch(buildEndpoint(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg =
        body?.error?.message ||
        body?.error?.error_data?.details ||
        body?.error_user_msg ||
        body?.message ||
        `HTTP ${res.status}`;
      await db.outbound.updateStatus(logId, "failed", null, errMsg);
      return { ok: false, error: errMsg, code: "PROVIDER_ERROR", logId };
    }
    // Meta returns:  { messaging_product, contacts:[...], messages:[{ id: "wamid..." }] }
    // BotPe gateway: { messaging_channel:"whatsapp", message:{ queue_id, message_status:"queued" } }
    const providerId: string =
      body?.messages?.[0]?.id ||
      body?.message?.queue_id ||
      body?.queue_id ||
      body?.id ||
      "";
    await db.outbound.updateStatus(logId, "sent", providerId, null);
    return { ok: true, providerId, logId };
  } catch (e: any) {
    const msg = e?.message || String(e);
    await db.outbound.updateStatus(logId, "failed", null, msg);
    return { ok: false, error: msg, code: "PROVIDER_ERROR", logId };
  }
}

/**
 * Convenience wrapper for the meeting reminder template (`inc_reminders_meetings`)
 * which has 3 body text parameters: { firstName, date, slot }.
 */
export async function sendMeetingReminderWA(args: {
  userId: string;
  to: string;
  firstName: string;
  date: string;
  slotLabel: string;
  attendeeId?: string | null;
}): Promise<WaSendResult> {
  const templateName = process.env.WABA_TEMPLATE_REMINDER || "inc_reminders_meetings";
  return sendWhatsAppTemplate({
    userId: args.userId,
    to: args.to,
    templateName,
    bodyParams: [args.firstName || "there", args.date || "", args.slotLabel || ""],
    attendeeId: args.attendeeId ?? null,
  });
}
