import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import HomeClient from "./HomeClient";
import { ATTENDEES, isIncId, rankAttendees, type Attendee } from "@/lib/data";
import { findSlimByIds } from "@/lib/bni";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await readSession();
  if (!u) redirect("/login");

  const tasks = await db.tasks.all(u.id);
  const meetings = (await db.meetings.list(u.id)).slice(0, 4);
  // Resolve BNI ids referenced by meetings/shared in one slim index pass so
  // non-INC contacts still render with a real name + avatar instead of "(unknown)".
  const sharedInbox = (await db.shared.inbox(u.id)).slice(0, 4);
  const referencedBniIds = new Set<string>();
  for (const m of meetings) {
    for (const id of (m as any).attendee_ids || []) if (!isIncId(id)) referencedBniIds.add(id);
  }
  for (const s of sharedInbox) if (!isIncId(s.attendee_id)) referencedBniIds.add(s.attendee_id);
  const bniSlim = findSlimByIds(Array.from(referencedBniIds));
  const bniById = new Map(bniSlim.map(b => [b.id, b]));

  function hydrateAttendee(id: string) {
    const inc = ATTENDEES.find(x => x.id === id);
    if (inc) return { id: inc.id, name: inc.name, profile_picture_url: inc.profile_picture_url, company: inc.company };
    const bni = bniById.get(id);
    if (bni) return { id: bni.id, name: bni.name, profile_picture_url: bni.profile_picture_url, company: bni.company };
    return { id, name: "(unknown)" };
  }

  const meetingsHydrated = meetings.map((m: any) => ({
    ...m,
    attendees: (m.attendee_ids || []).map((id: string) => hydrateAttendee(id)),
  }));
  const unread = await db.notifications.unreadCount(u.id);
  const ranked = rankAttendees(ATTENDEES, "", u.about_business || "").slice(0, 24);
  const sharedAttendees: Record<string, Attendee | undefined> = {};
  for (const s of sharedInbox) {
    const a = ATTENDEES.find(x => x.id === s.attendee_id);
    if (a) { sharedAttendees[s.attendee_id] = a; continue; }
    const bni = bniById.get(s.attendee_id);
    if (bni) {
      // Synthesise a minimal Attendee so the client can render the row.
      sharedAttendees[s.attendee_id] = {
        id: bni.id,
        name: bni.name,
        company: bni.company,
        profession: bni.profession,
        chapter_name: bni.chapter_name,
        city: bni.city,
        profile_picture_url: bni.profile_picture_url,
        is_director: bni.is_director,
      } as unknown as Attendee;
    }
  }
  const fromUserNames: Record<string, string> = {};
  for (const s of sharedInbox) {
    if (!fromUserNames[s.from_user_id]) {
      const fu = await db.users.findById(s.from_user_id);
      if (fu) fromUserNames[s.from_user_id] = (fu.first_name || "").trim();
    }
  }

  return (
    <HomeClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      tasks={tasks}
      meetings={meetingsHydrated as any}
      unread={unread}
      suggested={ranked}
      sharedInbox={sharedInbox.map(s => ({ ...s, attendee: sharedAttendees[s.attendee_id] || null, from_name: fromUserNames[s.from_user_id] || "Someone" }))}
    />
  );
}
