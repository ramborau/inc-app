import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadIndex, loadMeta } from "@/lib/bni";
import { ATTENDEES } from "@/lib/data";
import { ALL_INDIA_STATES, canonState, cityToState } from "@/lib/aimax";
import { AimaxIndex } from "./AimaxIndex";

export const dynamic = "force-dynamic";

export default async function AimaxPage() {
  const u = await readSession();
  if (!u) redirect("/login");
  const meta = loadMeta();
  const idx = loadIndex();
  const unread = await db.notifications.unreadCount(u.id);

  // Per-state member counts: BNI (derived via city→state) + INC (canon state)
  const stateCounts: Record<string, number> = {};
  for (const s of ALL_INDIA_STATES) stateCounts[s] = 0;
  for (const r of idx) {
    const st = cityToState(r.ci);
    if (st && stateCounts[st] !== undefined) stateCounts[st] += 1;
  }
  for (const a of ATTENDEES) {
    const st = canonState(a.state);
    if (st && stateCounts[st] !== undefined) stateCounts[st] += 1;
  }

  const featuredChapters = [...meta.chapters].sort((a, b) => b.count - a.count).slice(0, 10);
  const topRegions = meta.regions.slice(0, 5);
  const topCities = meta.cities.filter(c => c.name && c.name.toLowerCase() !== "unknown").slice(0, 5);

  return (
    <AimaxIndex
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      stateCounts={stateCounts}
      bniTotal={meta.total}
      incTotal={ATTENDEES.length}
      topRegions={topRegions}
      topCities={topCities}
      featuredChapters={featuredChapters}
    />
  );
}
