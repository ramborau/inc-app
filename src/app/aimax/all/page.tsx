import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadMeta } from "@/lib/bni";
import { ATTENDEES, uniqueValues } from "@/lib/data";
import { ALL_INDIA_STATES } from "@/lib/aimax";
import { AimaxAllClient } from "./AimaxAllClient";

export const dynamic = "force-dynamic";

// Build state→cities and state→chapters maps so the City + Chapter pickers
// can be filtered down based on the selected State without an extra round-trip.
function buildStateMaps() {
  const cities: Record<string, Set<string>> = {};
  const chapters: Record<string, Set<string>> = {};
  for (const a of ATTENDEES) {
    const s = (a.state || "").trim();
    const c = (a.city || "").trim();
    const ch = (a.chapter_name || "").trim();
    if (s && c) (cities[s] ??= new Set()).add(c);
    if (s && ch) (chapters[s] ??= new Set()).add(ch);
  }
  const out: { citiesByState: Record<string, string[]>; chaptersByState: Record<string, string[]> } = {
    citiesByState: {},
    chaptersByState: {},
  };
  for (const [k, v] of Object.entries(cities)) out.citiesByState[k] = Array.from(v).sort();
  for (const [k, v] of Object.entries(chapters)) out.chaptersByState[k] = Array.from(v).sort();
  return out;
}

export default async function AimaxAllPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const u = await readSession();
  if (!u) redirect("/login");
  const sp = await searchParams;
  const meta = loadMeta();
  const unread = await db.notifications.unreadCount(u.id);
  const incCities = uniqueValues("city").slice(0, 250);
  const incChapters = uniqueValues("chapter_name").slice(0, 600);
  const { citiesByState, chaptersByState } = buildStateMaps();
  return (
    <AimaxAllClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      bniMeta={{ total: meta.total, regions: meta.regions, cities: meta.cities }}
      incTotal={ATTENDEES.length}
      incCities={incCities}
      incChapters={incChapters}
      citiesByState={citiesByState}
      chaptersByState={chaptersByState}
      states={ALL_INDIA_STATES}
      initialState={sp?.state || ""}
    />
  );
}
