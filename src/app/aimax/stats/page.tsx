import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ATTENDEES } from "@/lib/data";
import { canonState } from "@/lib/aimax";
import { AimaxStatsClient } from "./AimaxStatsClient";

export const dynamic = "force-dynamic";

function topN(map: Map<string, number>, n: number): { name: string; count: number }[] {
  return [...map.entries()]
    .filter(([k]) => k && k.trim())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, count]) => ({ name, count }));
}

export default async function AimaxStatsPage() {
  const u = await readSession();
  if (!u) redirect("/login");
  const unread = await db.notifications.unreadCount(u.id);

  const total = ATTENDEES.length;
  let directors = 0;
  const regionMap = new Map<string, number>();
  const cityMap = new Map<string, number>();
  const categoryMap = new Map<string, number>();
  const chapterMap = new Map<string, number>();
  const stateMap = new Map<string, number>();
  let withPhone = 0;
  let withPhoto = 0;

  for (const a of ATTENDEES) {
    if (a.is_director) directors++;
    if (a.phones && a.phones.length) withPhone++;
    if (a.profile_picture_url) withPhoto++;
    const r = (a.region || "").trim(); if (r) regionMap.set(r, (regionMap.get(r) || 0) + 1);
    const c = (a.city || "").trim(); if (c) cityMap.set(c, (cityMap.get(c) || 0) + 1);
    const cat = (a.category || "").trim(); if (cat) categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
    const ch = (a.chapter_name || "").trim(); if (ch) chapterMap.set(ch, (chapterMap.get(ch) || 0) + 1);
    const st = canonState(a.state); if (st) stateMap.set(st, (stateMap.get(st) || 0) + 1);
  }

  return (
    <AimaxStatsClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      total={total}
      directors={directors}
      members={total - directors}
      withPhone={withPhone}
      withPhoto={withPhoto}
      topRegions={topN(regionMap, 10)}
      topCities={topN(cityMap, 10)}
      topCategories={topN(categoryMap, 10)}
      topChapters={topN(chapterMap, 10)}
      stateBreakdown={topN(stateMap, 40)}
    />
  );
}
