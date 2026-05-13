import { redirect, notFound } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { findById } from "@/lib/bni";
import { BniProfileClient } from "./BniProfileClient";

export const dynamic = "force-dynamic";

export default async function BniProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const u = await readSession();
  if (!u) redirect("/login");
  const { id } = await params;
  const profile = findById(decodeURIComponent(id));
  if (!profile) notFound();
  const unread = await db.notifications.unreadCount(u.id);
  return (
    <BniProfileClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      profile={profile}
    />
  );
}
