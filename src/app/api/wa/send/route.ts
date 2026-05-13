// POST /api/wa/send
// Send a WhatsApp template message via the Cloud API (BotPe CRM gateway).
//
// Body: { templateName?, to?, attendeeId?, bodyParams[], languageCode? }
//   - `to` may be supplied directly OR derived from `attendeeId` (INC/BNI).
//   - `bodyParams` is an ordered array of strings filling the template's body {{1}}/{{2}}/...
//   - `templateName` defaults to inc_reminders_meetings.
//
// Outbound gated to Rahul. Other owners get 403 OUTBOUND_LOCKED and should fall back
// to the wa.me:// link in the dialog.

import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, assertSameOrigin, parseBody, requireAuth, withErrors } from "@/lib/api";
import { sendWhatsAppTemplate } from "@/lib/whatsapp";
import { ATTENDEES, isIncId } from "@/lib/data";
import { findById as findBniById, findSlimByIds } from "@/lib/bni";
import { checkRateLimit } from "@/lib/rateLimit";

const BodySchema = z.object({
  templateName: z.string().optional(),
  to: z.string().optional(),
  attendeeId: z.string().optional(),
  bodyParams: z.array(z.string()).min(1).max(10),
  languageCode: z.string().optional(),
}).refine(b => !!b.to || !!b.attendeeId, { message: "to or attendeeId required" });

function resolvePhone(id: string): string | null {
  if (isIncId(id)) {
    const a = ATTENDEES.find(x => x.id === id);
    if (!a) return null;
    return a.phones?.[0]?.e164 || a.phone_primary?.e164 || null;
  }
  const full = findBniById(id);
  if (full) return full.phones?.[0]?.e164 || full.phone_primary?.e164 || null;
  const slim = findSlimByIds([id])[0];
  if (slim && (slim as any).phone) return (slim as any).phone;
  return null;
}

export const POST = withErrors(async (req: Request) => {
  const csrf = await assertSameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  const user = auth.data;

  const rl = await checkRateLimit({ scope: "wa:send", limit: 30, windowSec: 60 }, user.id);
  if (!rl.ok) return rl.res;

  const parsed = await parseBody(req, BodySchema);
  if (!parsed.ok) return parsed.res;
  const { templateName, to, attendeeId, bodyParams, languageCode } = parsed.data;

  let recipient = to || null;
  if (!recipient && attendeeId) {
    recipient = resolvePhone(attendeeId);
    if (!recipient) return apiError("No phone number on file for this attendee", 400);
  }
  if (!recipient) return apiError("Recipient phone required", 400);

  const result = await sendWhatsAppTemplate({
    userId: user.id,
    to: recipient,
    templateName: templateName || process.env.WABA_TEMPLATE_REMINDER || "inc_reminders_meetings",
    bodyParams,
    languageCode,
    attendeeId: attendeeId || null,
  });

  if (!result.ok) {
    const status = result.code === "OUTBOUND_LOCKED" ? 403 : result.code === "NO_API_KEY" ? 503 : 502;
    return NextResponse.json({ ok: false, code: result.code, error: result.error, logId: result.logId }, { status });
  }
  return NextResponse.json({ ok: true, providerId: result.providerId, logId: result.logId });
});
