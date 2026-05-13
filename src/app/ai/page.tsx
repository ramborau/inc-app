import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES, rankAttendees } from "@/lib/data";
import AiClient from "./AiClient";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await readSession();
  if (!u) redirect("/login");
  const suggested = rankAttendees(ATTENDEES, "", u.about_business || "").slice(0, 12);
  const unread = await db.notifications.unreadCount(u.id);
  const threads = (await db.threads.all(u.id)).slice(0, 20);
  return (
    <AiClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      suggested={suggested}
      threads={threads}
    />
  );
}
