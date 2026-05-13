import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES, isIncId, type Attendee } from "@/lib/data";
import { findSlimByIds } from "@/lib/bni";
import SharedClient from "./SharedClient";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await readSession();
  if (!u) redirect("/login");
  const inbox = await db.shared.inbox(u.id);
  const sent = await db.shared.sent(u.id);
  const allUsers = await db.users.all();
  const usersById: Record<string, string> = {};
  for (const x of allUsers) usersById[x.id] = (x.first_name || "").trim();

  // Resolve any non-INC ids in either list against the BNI slim index so
  // shared BNI contacts also render (previously they were filtered out).
  const bniIds = new Set<string>();
  for (const s of [...inbox, ...sent]) if (!isIncId(s.attendee_id)) bniIds.add(s.attendee_id);
  const bniById = new Map(findSlimByIds(Array.from(bniIds)).map(b => [b.id, b]));

  function resolve(id: string): Attendee | null {
    const inc = ATTENDEES.find(x => x.id === id);
    if (inc) return inc;
    const bni = bniById.get(id);
    if (!bni) return null;
    return {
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

  function withAtt<T extends { attendee_id: string }>(arr: T[]): (T & { attendee: Attendee | null })[] {
    return arr.map(s => ({ ...s, attendee: resolve(s.attendee_id) }));
  }
  const unread = await db.notifications.unreadCount(u.id);
  return (
    <SharedClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      inbox={withAtt(inbox)}
      sent={withAtt(sent)}
      usersById={usersById}
      unread={unread}
    />
  );
}
