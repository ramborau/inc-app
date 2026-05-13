import { redirect } from "next/navigation";
import Link from "next/link";
import { readSession } from "@/lib/auth";
import { ATTENDEES } from "@/lib/data";
import { db } from "@/lib/db";
import ContactDetailClient from "./ContactDetailClient";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const u = await readSession();
  if (!u) redirect("/login");
  const { id } = await params;
  const a = ATTENDEES.find(x => x.id === decodeURIComponent(id));
  if (!a) {
    return (
      <div className="p-6">
        <Link href="/contacts" className="underline">← Back to contacts</Link>
        <div className="text-muted-foreground mt-3">Contact not found.</div>
      </div>
    );
  }
  const shortlist = await db.shortlist.list(u.id);
  const unread = await db.notifications.unreadCount(u.id);
  return (
    <ContactDetailClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      attendee={a}
      isShortlisted={shortlist.includes(a.id)}
      unread={unread}
    />
  );
}
