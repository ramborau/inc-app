import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import ScanClient from "./ScanClient";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await readSession();
  if (!u) redirect("/login");
  const unread = await db.notifications.unreadCount(u.id);
  return <ScanClient user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }} unread={unread} />;
}
