import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import StatsClient from "./StatsClient";

export const dynamic = "force-dynamic";

export default async function Page() {
  const u = await readSession();
  if (!u) redirect("/login");

  const users = await db.users.all();
  const all = await db.events.countsByUserAndKind();
  const map: Record<string, Record<string, number>> = {};
  for (const r of all) {
    if (!map[r.user_id]) map[r.user_id] = {};
    map[r.user_id][r.kind] = r.c;
  }
  const teams = users.map(usr => ({
    id: usr.id,
    name: (usr.first_name || "").trim() || usr.email,
    counts: map[usr.id] || {},
  }));

  const me = { id: u.id, counts: await db.events.countsByKind(u.id) };
  const unread = await db.notifications.unreadCount(u.id);

  return (
    <StatsClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      me={me}
      teams={teams}
    />
  );
}
