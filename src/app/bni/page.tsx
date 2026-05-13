import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadMeta } from "@/lib/bni";
import { BniClient } from "./BniClient";

export const dynamic = "force-dynamic";

export default async function BniPage() {
  const u = await readSession();
  if (!u) redirect("/login");
  const meta = loadMeta();
  const unread = await db.notifications.unreadCount(u.id);
  return (
    <BniClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      meta={{
        total: meta.total,
        chapters_count: meta.chapters.length,
        regions: meta.regions.slice(0, 30),
        cities: meta.cities.slice(0, 50),
        chapters: meta.chapters.slice(0, 200),
      }}
    />
  );
}
