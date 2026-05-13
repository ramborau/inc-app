import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadIndex, loadMeta } from "@/lib/bni";
import { ALL_INDIA_STATES } from "@/lib/aimax";
import { AimaxFiltersClient } from "./AimaxFiltersClient";

export const dynamic = "force-dynamic";

export default async function AimaxFiltersPage() {
  const u = await readSession();
  if (!u) redirect("/login");
  const meta = loadMeta();
  const idx = loadIndex();
  const unread = await db.notifications.unreadCount(u.id);

  // Derive unique professions (compact)
  const profSet = new Map<string, number>();
  for (const r of idx) {
    const p = (r.pr || "").trim();
    if (!p) continue;
    profSet.set(p, (profSet.get(p) || 0) + 1);
  }
  const professions = [...profSet.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 600)
    .map(([name, count]) => ({ name, count }));

  return (
    <AimaxFiltersClient
      user={{ id: u.id, first_name: u.first_name || "", last_name: u.last_name || "", email: u.email }}
      unread={unread}
      meta={{
        chapters: meta.chapters,
        regions: meta.regions,
        cities: meta.cities,
      }}
      states={ALL_INDIA_STATES}
      professions={professions}
    />
  );
}
