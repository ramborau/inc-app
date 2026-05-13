import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES, isIncId } from "@/lib/data";
import { findSlimByIds } from "@/lib/bni";
import TasksClient from "./TasksClient";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await readSession();
  if (!u) redirect("/login");

  const tasks = await db.tasks.all(u.id);
  const meetingsRaw = await db.meetings.list(u.id);
  const recentCalls = await db.events.recent(u.id, "call", 50);

  // Collect all referenced BNI ids in one pass and resolve via the slim index
  // so meeting cards and call rows show real names instead of "(unknown)".
  const bniIds = new Set<string>();
  for (const m of meetingsRaw) {
    for (const id of (m as any).attendee_ids || []) if (id && !isIncId(id)) bniIds.add(id);
  }
  for (const e of recentCalls) {
    if ((e as any).attendee_id && !isIncId((e as any).attendee_id)) bniIds.add((e as any).attendee_id);
  }
  // Tasks may also point at a BNI id (handshake-saved meeting → task).
  for (const t of tasks) {
    if (t.attendee_id && !isIncId(t.attendee_id)) bniIds.add(t.attendee_id);
  }
  const bniById = new Map(findSlimByIds(Array.from(bniIds)).map(b => [b.id, b]));

  function hydrate(id: string) {
    const a = ATTENDEES.find(x => x.id === id);
    if (a) return { id: a.id, name: a.name, profile_picture_url: a.profile_picture_url, company: a.company };
    const bni = bniById.get(id);
    if (bni) return { id: bni.id, name: bni.name, profile_picture_url: bni.profile_picture_url, company: bni.company };
    return { id, name: "(unknown)" };
  }

  // Build the avatar maps the client will consult before falling back to initials.
  // 1) id → profile picture (covers tasks with attendee_id set, handshake-saved meeting tasks).
  // 2) phone-digits → profile picture (covers booking-derived tasks whose attendee_id is null but
  //    whose guest phone matches an INC delegate or BNI member on file).
  const avatarById: Record<string, string> = {};
  const avatarByPhone: Record<string, string> = {};
  const nameById: Record<string, string> = {};
  const nameByPhone: Record<string, string> = {};
  // Tasks with attendee_id → lookup INC then BNI for profile pic.
  for (const t of tasks) {
    if (!t.attendee_id) continue;
    if (avatarById[t.attendee_id]) continue;
    if (isIncId(t.attendee_id)) {
      const a = ATTENDEES.find(x => x.id === t.attendee_id);
      if (a?.profile_picture_url) avatarById[t.attendee_id] = a.profile_picture_url;
      if (a?.name) nameById[t.attendee_id] = a.name;
    } else {
      const bni = bniById.get(t.attendee_id);
      if (bni?.profile_picture_url) avatarById[t.attendee_id] = bni.profile_picture_url;
      if (bni?.name) nameById[t.attendee_id] = bni.name;
    }
  }
  // Booking-derived tasks (attendee_id is null) carry the phone in the notes field.
  // Extract once and match against ATTENDEES — that table is bundled, 2.8k rows, fast.
  const bookingPhones = new Set<string>();
  for (const t of tasks) {
    if (t.kind !== "meeting" || t.attendee_id || !t.notes) continue;
    const m = t.notes.match(/\+?\d[\d\s\-]{7,}/);
    if (!m) continue;
    const digits = m[0].replace(/\D/g, "");
    if (digits) bookingPhones.add(digits);
  }
  if (bookingPhones.size > 0) {
    for (const a of ATTENDEES) {
      const candidates = [a.phone_primary?.e164, ...(a.phones || []).map(p => p?.e164)]
        .filter(Boolean) as string[];
      for (const e of candidates) {
        const d = e.replace(/\D/g, "");
        if (bookingPhones.has(d)) {
          if (a.profile_picture_url) avatarByPhone[d] = a.profile_picture_url;
          if (a.name) nameByPhone[d] = a.name;
        }
      }
    }
  }

  const meetings = meetingsRaw.map((m: any) => ({
    ...m,
    attendees: (m.attendee_ids || []).map((id: string) => hydrate(id)),
  }));
  const callRows = recentCalls.map((e: any) => {
    const aid = e.attendee_id;
    const inc = aid ? ATTENDEES.find(x => x.id === aid) : null;
    const bni = aid && !inc ? bniById.get(aid) : null;
    return {
      id: e.id,
      attendee_id: aid,
      created_at: e.created_at,
      name: inc?.name || bni?.name || e.meta?.name || "(unknown)",
      company: inc?.company || bni?.company || "",
      profile_picture_url: inc?.profile_picture_url || bni?.profile_picture_url || "",
      source: e.meta?.source || "",
    };
  });
  const unread = await db.notifications.unreadCount(u.id);

  return (
    <TasksClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      tasks={tasks}
      meetings={meetings}
      calls={callRows}
      avatarById={avatarById}
      avatarByPhone={avatarByPhone}
      nameById={nameById}
      nameByPhone={nameByPhone}
    />
  );
}

