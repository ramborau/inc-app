import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import GalleryClient from "./GalleryClient";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await readSession();
  if (!u) redirect("/login");
  const images = await db.images.list(u.id);
  const unread = await db.notifications.unreadCount(u.id);
  return (
    <GalleryClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      images={images}
    />
  );
}
