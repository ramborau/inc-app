import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Returns a list of local notifications the client should schedule on the device.
// Includes:
//  - upcoming task reminders (TASK_DUE)
//  - recently shared contacts (SHARED_CONTACT, immediate ping if unseen)
//  - meeting follow-ups (MEETING_REMINDER) — derived from tasks tagged with attendee_id
export async function GET() {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const out: Array<{ id: number; title: string; body?: string; at?: string; type: string; extra?: any }> = [];

    // Tasks: schedule a reminder on the date.
    const tasks = (await db.tasks.all(u.id)).filter(t => !t.done);
    for (const t of tasks) {
      const at = pickReminderAt(t.date, t.slot || "");
      if (!at) continue;
      const att = t.attendee_id ? ATTENDEES.find(a => a.id === t.attendee_id) : null;
      const phone = att?.phones?.[0]?.e164 || att?.phone_primary?.e164 || "";
      out.push({
        id: hashId(t.id),
        title: att ? `Meet ${att.name.split(" ")[0]}` : t.title,
        body: att ? `${t.kind.toUpperCase()} · ${att.company || att.profession || ""}` : (t.notes || t.kind),
        at: at.toISOString(),
        type: att && phone ? "MEETING_REMINDER" : "TASK_DUE",
        extra: { task_id: t.id, attendee_id: t.attendee_id, phone, message: att ? `Hi ${att.name.split(" ")[0]}, ` : "", href: `/me` },
      });
    }

    // Shared inbox: notify on first 3 unread shared contacts (immediate, slight stagger).
    const inbox = (await db.shared.inbox(u.id)).slice(0, 3);
    let staggerSec = 5;
    for (const s of inbox) {
      const att = ATTENDEES.find(a => a.id === s.attendee_id);
      if (!att) continue;
      const phone = att.phones?.[0]?.e164 || att.phone_primary?.e164 || "";
      out.push({
        id: hashId(`shared-${s.id}`),
        title: `Contact shared with you`,
        body: `${att.name} — open to follow up`,
        at: new Date(Date.now() + staggerSec * 1000).toISOString(),
        type: "SHARED_CONTACT",
        extra: { href: `/contacts/${att.id}`, phone, message: `Hi ${att.name.split(" ")[0]}, ` },
      });
      staggerSec += 8;
    }

    return NextResponse.json({ scheduled: out });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

function pickReminderAt(dateIso: string, slot: string): Date | null {
  const d = new Date(dateIso);
  if (isNaN(+d)) return null;
  // Map slot to a representative hour.
  const hourBySlot: Record<string, number> = {
    morning: 9, afternoon: 14, evening: 18,
    "9-12": 9, "12-3": 12, "3-7": 15, "7-9": 19,
  };
  const h = hourBySlot[slot] ?? 9;
  d.setHours(h, 0, 0, 0);
  // 15-min lead time
  const remind = new Date(d.getTime() - 15 * 60 * 1000);
  if (remind.getTime() < Date.now() + 30_000) return null; // skip past
  return remind;
}

// Stable 31-bit positive integer hash for notification IDs.
function hashId(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
