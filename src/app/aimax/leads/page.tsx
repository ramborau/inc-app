import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { AimaxLeadsClient } from "./AimaxLeadsClient";

export const dynamic = "force-dynamic";

export default async function AimaxLeadsPage() {
  const u = await readSession();
  if (!u) redirect("/login");
  const unread = await db.notifications.unreadCount(u.id);
  return (
    <AimaxLeadsClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      about={(u.about_business || "").slice(0, 800)}
    />
  );
}
