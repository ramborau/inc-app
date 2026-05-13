// POST /api/email/send
// Dispatch a branded email using one of the templates in src/lib/emailTemplates.ts.
// Body: { template, recipient, activity?, intro? }
//   template: thankYou | meetingReminder | bookingConfirmation | followUpNudge | referralIntro
//   recipient: { email, firstName?, fullName?, company?, profession?, city?, chapter? }
//                — OR { attendeeId } to look up the INC/BNI record automatically.
//   activity:  { date?, slotLabel?, outcome?, totalScore?, tags?, opportunity?, followUp? }
//   intro:     (referralIntro only) { name, company?, reason? }

import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, assertSameOrigin, parseBody, requireAuth, withErrors } from "@/lib/api";
import { sendEmail } from "@/lib/email";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getOwner,
  thankYouAfterMeeting,
  meetingReminder,
  bookingConfirmation,
  followUpNudge,
  referralIntro,
  type RecipientCtx,
  type ActivityCtx,
  type EmailRender,
} from "@/lib/emailTemplates";
import { ATTENDEES, isIncId } from "@/lib/data";
import { findById as findBniById } from "@/lib/bni";

const ActivitySchema = z.object({
  date: z.string().optional(),
  slotLabel: z.string().optional(),
  outcome: z.string().optional(),
  totalScore: z.number().optional(),
  tags: z.array(z.string()).optional(),
  opportunity: z.enum(["None", "Low", "Medium", "High", "Immediate"]).optional(),
  followUp: z.enum(["No Follow-Up", "Later", "This Month", "This Week", "Immediate"]).optional(),
  meetingType: z.enum(["one-on-one", "chapter", "discovery", "follow-up"]).optional(),
  notes: z.string().optional(),
}).optional();

const RecipientSchema = z.object({
  attendeeId: z.string().optional(),
  email: z.string().email().optional(),
  firstName: z.string().optional(),
  fullName: z.string().optional(),
  company: z.string().optional(),
  profession: z.string().optional(),
  city: z.string().optional(),
  chapter: z.string().optional(),
}).refine(r => !!r.email || !!r.attendeeId, { message: "email or attendeeId required" });

const BodySchema = z.object({
  template: z.enum(["thankYou", "meetingReminder", "bookingConfirmation", "followUpNudge", "referralIntro"]),
  recipient: RecipientSchema,
  activity: ActivitySchema,
  intro: z.object({
    name: z.string(),
    company: z.string().optional(),
    reason: z.string().optional(),
  }).optional(),
  /** Optional hours-before for reminder template. */
  hoursBefore: z.number().optional(),
});

function resolveAttendee(id: string): {
  email?: string;
  firstName?: string;
  fullName?: string;
  company?: string;
  profession?: string;
  city?: string;
  chapter?: string;
  attendeeId: string;
} | null {
  if (isIncId(id)) {
    const a = ATTENDEES.find(x => x.id === id);
    if (!a) return null;
    return {
      attendeeId: a.id,
      email: a.email || undefined,
      firstName: (a.name || "").split(" ")[0],
      fullName: a.name,
      company: a.company || undefined,
      profession: a.profession || undefined,
      city: a.city || undefined,
      chapter: a.chapter_name || undefined,
    };
  }
  const full = findBniById(id);
  if (!full) return null;
  return {
    attendeeId: id,
    email: full.email || undefined,
    firstName: (full.name || "").split(" ")[0],
    fullName: full.name,
    company: full.company || undefined,
    profession: full.profession || full.designation || undefined,
    city: full.city || undefined,
    chapter: full.chapter_name || undefined,
  };
}

export const POST = withErrors(async (req: Request) => {
  const csrf = await assertSameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  const user = auth.data;

  const rl = await checkRateLimit({ scope: "email:send", limit: 30, windowSec: 60 }, user.id);
  if (!rl.ok) return rl.res;

  const parsed = await parseBody(req, BodySchema);
  if (!parsed.ok) return parsed.res;
  const { template, recipient, activity = {}, intro, hoursBefore } = parsed.data;

  const owner = getOwner(user.id);
  if (!owner) return apiError("Sender profile unknown", 400);

  // Resolve recipient context — accept either an explicit email/profile object or an attendee id.
  let recipientCtx: RecipientCtx & { email?: string; attendeeId?: string } = { ...recipient };
  if (recipient.attendeeId) {
    const resolved = resolveAttendee(recipient.attendeeId);
    if (!resolved) return apiError("Attendee not found", 404);
    recipientCtx = { ...resolved, ...recipient };
  }
  if (!recipientCtx.email) {
    return apiError("Recipient email missing — no email on file for this attendee", 400);
  }

  let rendered: EmailRender;
  switch (template) {
    case "thankYou":
      rendered = thankYouAfterMeeting({ owner, recipient: recipientCtx, activity: activity as ActivityCtx });
      break;
    case "meetingReminder":
      rendered = meetingReminder({ owner, recipient: recipientCtx, activity: activity as ActivityCtx, hoursBefore });
      break;
    case "bookingConfirmation":
      rendered = bookingConfirmation({ owner, recipient: recipientCtx, activity: activity as ActivityCtx });
      break;
    case "followUpNudge":
      rendered = followUpNudge({ owner, recipient: recipientCtx, activity: activity as ActivityCtx });
      break;
    case "referralIntro":
      if (!intro) return apiError("intro { name } required for referralIntro", 400);
      rendered = referralIntro({ owner, recipient: recipientCtx, activity: activity as ActivityCtx, introTo: intro });
      break;
  }

  const result = await sendEmail({
    userId: user.id,
    to: recipientCtx.email!,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    replyTo: owner.email,
    attendeeId: recipientCtx.attendeeId || null,
    templateId: template,
  });

  if (!result.ok) {
    const status = result.code === "OUTBOUND_LOCKED" ? 403 : result.code === "NO_API_KEY" ? 503 : 502;
    return NextResponse.json({ ok: false, code: result.code, error: result.error, logId: result.logId }, { status });
  }
  return NextResponse.json({ ok: true, providerId: result.providerId, logId: result.logId });
});
