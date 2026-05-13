import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { OWNERS, SLOTS } from "@/lib/owners";
import libphonenumber from "google-libphonenumber";
import { sendEmail } from "@/lib/email";
import { bookingConfirmation, getOwner } from "@/lib/emailTemplates";
import { sendWhatsAppTemplate } from "@/lib/whatsapp";
import { formatDateFriendly, slotTimeText, INC_LOCATION } from "@/lib/bookingFormat";

// Map slot ids to a 24h start hour (IST). Used to derive remind_at.
const SLOT_START_HOUR: Record<string, number> = {
  "9-12": 9,
  "12-3": 12,
  "3-7": 15,
  "7-9": 19,
};

// Build an ISO datetime in IST (UTC+5:30) representing (date, hour). Used to
// schedule a reminder ~1h before the meeting starts.
function remindAtForBooking(dateYmd: string, slot: string, hoursBefore = 1): string | null {
  const startHr = SLOT_START_HOUR[slot];
  if (typeof startHr !== "number") return null;
  // Construct an IST wall-clock date then convert to ISO UTC.
  const [y, m, d] = dateYmd.split("-").map(Number);
  if (!y || !m || !d) return null;
  // IST is UTC+05:30; remind hour in IST = startHr - hoursBefore. Clamp to 6 AM.
  const remindHr = Math.max(6, startHr - hoursBefore);
  // Create as if local time were IST: build epoch ms = UTC(y,m-1,d, remindHr-5, -30)
  const utcDate = new Date(Date.UTC(y, m - 1, d, remindHr - 5, -30));
  return utcDate.toISOString();
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const phoneUtil = libphonenumber.PhoneNumberUtil.getInstance();
const PNF = libphonenumber.PhoneNumberFormat;

const VALID_OWNER_IDS: Set<string> = new Set(Object.values(OWNERS).map((o) => o.id));
const VALID_SLOT_IDS: Set<string> = new Set(SLOTS.map((s) => s.id));

function badRequest(msg: string) {
  return NextResponse.json({ error: msg }, { status: 400 });
}

// PUBLIC — no auth required.
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const owner_id = String(body?.owner_id || "").trim();
    const first_name = String(body?.first_name || "").trim();
    const last_name = String(body?.last_name || "").trim();
    const phone_e164 = String(body?.phone_e164 || "").trim();
    const phone_country = String(body?.phone_country || "").trim().toUpperCase() || null;
    const url = String(body?.url || "").trim() || null;
    const date = String(body?.date || "").trim();
    const slot = String(body?.slot || "").trim();
    const guest_email = String(body?.email || "").trim().toLowerCase() || null;

    if (!VALID_OWNER_IDS.has(owner_id)) return badRequest("Invalid owner_id");
    if (!first_name || first_name.length < 2) return badRequest("first_name required");
    if (!last_name) return badRequest("last_name required");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return badRequest("date must be yyyy-MM-dd");
    if (!VALID_SLOT_IDS.has(slot)) return badRequest("Invalid slot");

    // Server-side phone validation — never trust client.
    let validatedE164 = "";
    try {
      const parsed = phoneUtil.parse(phone_e164, phone_country || undefined);
      const valid = phoneUtil.isValidNumber(parsed);
      if (!valid) return badRequest("Invalid phone number");
      validatedE164 = phoneUtil.format(parsed, PNF.E164);
    } catch {
      return badRequest("Invalid phone number");
    }

    // URL sanity (optional)
    if (url) {
      try {
        const u = new URL(url);
        if (u.protocol !== "http:" && u.protocol !== "https:") return badRequest("Invalid URL scheme");
      } catch {
        return badRequest("Invalid URL");
      }
    }

    // Slots are tentative — multiple guests may book the same slot.

    const booking = await db.bookings.create({
      id: "bk_" + crypto.randomUUID(),
      owner_id,
      guest_first_name: first_name.slice(0, 60),
      guest_last_name: last_name.slice(0, 60),
      guest_phone_e164: validatedE164,
      guest_phone_country: phone_country,
      meeting_url: url ? url.slice(0, 500) : null,
      date,
      slot,
      status: "confirmed",
      created_at: new Date().toISOString(),
    });

    // Mirror the booking into the owner's tasks so it shows up under "my Meetings"
    // and schedule a reminder ~1h before slot start (IST).
    const remindIso = remindAtForBooking(date, slot, 1);
    try {
      await db.tasks.create({
        id: crypto.randomUUID(),
        user_id: owner_id,
        attendee_id: null,
        kind: "meeting",
        title: `Meeting with ${first_name} ${last_name}`.trim(),
        notes: `Booked via /bookings · ${validatedE164}${guest_email ? ` · ${guest_email}` : ""}`,
        date,
        slot,
        done: false,
        created_at: new Date().toISOString(),
        remind_at: remindIso,
        reminder_status: remindIso ? "pending" : null,
      });
    } catch {}

    // Drop a notification into the owner's bell so they see the inbound booking
    // even if they weren't watching the page.
    try {
      await db.notifications.create({
        id: crypto.randomUUID(),
        user_id: owner_id,
        kind: "shared",
        title: `New booking: ${first_name} ${last_name}`.trim(),
        body: `${date} · ${slot}${guest_email ? ` · ${guest_email}` : ""} · ${validatedE164}`,
        payload: { kind: "booking", booking_id: booking.id, date, slot, phone: validatedE164, email: guest_email },
        read: false,
        created_at: new Date().toISOString(),
      });
    } catch (e) { console.error("[bookings] notification create failed", e); }

    // Compute shared "fancy" date + slot strings used identically by both the WA
    // template and the email. Keeps the guest experience consistent across channels.
    const owner = getOwner(owner_id);
    const slotMeta = SLOTS.find(s => s.id === slot);
    const friendlyDate = formatDateFriendly(date);   // "15th May"
    const slotText = slotTimeText(slot);             // "Afternoon Slot (12:00 PM – 3:00 PM)"

    // Branded email (Rahul-only via outboundAccess gate).
    if (guest_email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guest_email) && owner) {
      const rendered = bookingConfirmation({
        owner,
        recipient: {
          firstName: first_name,
          fullName: `${first_name} ${last_name}`.trim(),
        },
        activity: {
          date,
          slotLabel: slotMeta?.label,
          // Stash the fancy strings on activity.notes so the template can render
          // them without changing the template type signature. (See emailTemplates.bookingConfirmation.)
          notes: JSON.stringify({ friendlyDate, slotText, location: INC_LOCATION }),
        },
      });
      sendEmail({
        userId: owner_id,
        to: guest_email,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        replyTo: owner.email,
        attendeeId: null,
        templateId: "bookingConfirmation",
      }).catch((e) => console.error("[bookings] confirmation send failed", e?.message || e));
    }

    // WhatsApp template `inc_reminders_meetings`. 3 body parameters, formatted
    // with emojis + markdown the way the WhatsApp client renders bold and lists.
    if (validatedE164 && owner) {
      const ownerName = owner.name || `${owner.firstName}`;
      const params = [
        `✨ *${first_name}*`,
        `🤝 *Your meeting with ${ownerName} has been successfully booked!* 🚀 Looking forward to connecting and discussing automation, AI & business growth opportunities.`,
        `📅 *${friendlyDate}* | ⏰ *${slotText}* 📍 ${INC_LOCATION}`,
      ];
      sendWhatsAppTemplate({
        userId: owner_id,
        to: validatedE164,
        templateName: process.env.WABA_TEMPLATE_REMINDER || "inc_reminders_meetings",
        bodyParams: params,
        attendeeId: null,
      }).catch((e) => console.error("[bookings] WA confirmation send failed", e?.message || e));
    }

    return NextResponse.json({ ok: true, booking });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
