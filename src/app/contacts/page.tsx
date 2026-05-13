import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES, rankAttendees, uniqueValues } from "@/lib/data";
import ContactsClient from "./ContactsClient";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await readSession();
  if (!u) redirect("/login");
  // Only ship the lightweight metadata + first 300 contacts to client; rest is fetched on demand.
  const ranked = rankAttendees(ATTENDEES, "", u.about_business || "");
  const tops = ranked.slice(0, 80);
  const topIds = tops.map(a => a.id);
  const restPool = ATTENDEES.filter(a => !tops.includes(a));
  const ordered = [...tops, ...restPool];
  const initial = ordered.slice(0, 60).map(a => ({
    id: a.id, name: a.name, company: a.company, designation: a.designation,
    profession: a.profession, category: a.category, chapter_name: a.chapter_name,
    city: a.city, state: a.state, region: a.region,
    profile_picture_url: a.profile_picture_url, is_director: a.is_director,
    phones: (a.phones || []).slice(0, 1), phone_primary: a.phone_primary,
    my_business: (a.my_business || "").slice(0, 220),
  }));
  const total = ordered.length;
  const shortlist = await db.shortlist.list(u.id);
  const unread = await db.notifications.unreadCount(u.id);
  return (
    <ContactsClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      initial={initial as any}
      total={total}
      topMatchIds={topIds}
      shortlist={shortlist}
      unread={unread}
      cities={uniqueValues("city")}
      categories={uniqueValues("category")}
      chapters={uniqueValues("chapter_name")}
    />
  );
}
