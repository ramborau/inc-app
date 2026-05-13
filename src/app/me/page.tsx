import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import MeClient from "./MeClient";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await readSession();
  if (!u) redirect("/login");
  const unread = await db.notifications.unreadCount(u.id);
  const tasks = await db.tasks.all(u.id);
  const shortlist = (await db.shortlist.list(u.id)).length;
  return (
    <MeClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email, about_business: u.about_business || "" }}
      unread={unread}
      counts={{ tasks: tasks.length, done: tasks.filter(t => t.done).length, shortlist }}
    />
  );
}
