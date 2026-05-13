// Server-rendered tracking page. Shows everyone who opened the logged-in owner's
// personalised /bookings link (?id=<attendeeId>), split into INC and BNI tabs.
// Each contact aggregates all their visits with rich per-visit metadata
// (time, user-agent, device, browser, source). Tap a row to see the full
// contact card + visit history.

import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES, isIncId } from "@/lib/data";
import { loadIndex } from "@/lib/bni";
import TrackingClient, { type VisitorRow, type RawVisit } from "./TrackingClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Link tracking · BotPe INC",
  description: "See who's opened your booking link.",
};

export default async function Page() {
  const user = await readSession();
  if (!user) redirect("/login?next=/tracking");

  const unread = await db.notifications.unreadCount(user.id);
  const raw = await db.linkVisits.recent(user.id, 1000);
  if (raw.length === 0) {
    return <TrackingClient user={user} unread={unread} rows={[]} />;
  }

  // Group raw visits by attendee.
  const byAttendee = new Map<string, RawVisit[]>();
  for (const v of raw as any[]) {
    const aid = String(v.attendee_id);
    if (!byAttendee.has(aid)) byAttendee.set(aid, []);
    byAttendee.get(aid)!.push({
      id: v.id,
      attendee_id: aid,
      source: v.source,
      referer: v.referer || null,
      user_agent: v.user_agent || null,
      ip: v.ip || null,
      created_at: v.created_at,
    });
  }

  const incIds = Array.from(byAttendee.keys()).filter(id => isIncId(id));
  const bniIds = Array.from(byAttendee.keys()).filter(id => !isIncId(id));

  const rows: VisitorRow[] = [];

  // INC enrichment from the bundled module.
  for (const id of incIds) {
    const a = ATTENDEES.find(x => x.id === id);
    if (!a) continue;
    const visits = byAttendee.get(id)!.sort((x, y) => y.created_at.localeCompare(x.created_at));
    rows.push({
      attendee_id: id,
      visits,
      row: {
        id: a.id,
        name: a.name,
        company: a.company || undefined,
        profession: a.profession || undefined,
        category: a.category || undefined,
        chapter_name: a.chapter_name || undefined,
        city: a.city || undefined,
        region: a.region || undefined,
        profile_picture_url: a.profile_picture_url || undefined,
        is_director: !!a.is_director,
        has_phone: !!(a.phone_primary?.e164 || a.phones?.[0]?.e164),
        source: "inc",
        phones: a.phones,
        phone_primary: a.phone_primary,
      },
    });
  }

  // BNI enrichment from the index (single pass).
  if (bniIds.length) {
    const wanted = new Set(bniIds);
    const byId = new Map<string, ReturnType<typeof loadIndex>[number]>();
    for (const r of loadIndex()) {
      if (wanted.has(r.id)) byId.set(r.id, r);
      if (byId.size === wanted.size) break;
    }
    for (const id of bniIds) {
      const r = byId.get(id);
      if (!r) continue;
      const visits = byAttendee.get(id)!.sort((x, y) => y.created_at.localeCompare(x.created_at));
      rows.push({
        attendee_id: id,
        visits,
        row: {
          id: r.id,
          name: r.name,
          company: r.co || undefined,
          profession: r.pr || undefined,
          chapter_name: r.ch || undefined,
          city: r.ci || undefined,
          region: r.rg || undefined,
          profile_picture_url: r.img || undefined,
          is_director: !!r.dir,
          has_phone: !!r.ph,
          source: "bni",
        },
      });
    }
  }

  // Sort by most-recent visit.
  rows.sort((a, b) => (b.visits[0]?.created_at || "").localeCompare(a.visits[0]?.created_at || ""));

  return <TrackingClient user={user} unread={unread} rows={rows} />;
}
