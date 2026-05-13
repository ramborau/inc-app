import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import ScannedClient from "./ScannedClient";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await readSession();
  if (!u) redirect("/login");
  const myCards = await db.scanned.all(u.id);
  const otherCards = await db.scanned.others(u.id);
  const unread = await db.notifications.unreadCount(u.id);
  return <ScannedClient
    user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
    unread={unread}
    cards={myCards}
    otherCards={otherCards}
  />;
}
