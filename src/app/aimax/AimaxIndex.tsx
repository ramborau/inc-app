"use client";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { DesktopOnly } from "@/components/aimax/DesktopOnly";
import { IndiaMap } from "@/components/aimax/IndiaMap";
import { AimaxNav } from "./AimaxNav";
import { Sparkles, Globe, Users, BadgeCheck, MapPin, Building2, TrendingUp, ArrowRight } from "lucide-react";

type Chapter = { name: string; slug: string; count: number };
type Region = { name: string; count: number };
type City = { name: string; count: number };

export function AimaxIndex({
  user, unread, stateCounts, bniTotal, incTotal, topRegions, topCities, featuredChapters,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  unread: number;
  stateCounts: Record<string, number>;
  bniTotal: number;
  incTotal: number;
  topRegions: Region[];
  topCities: City[];
  featuredChapters: Chapter[];
}) {
  const totalReach = bniTotal + incTotal;
  return (
    <AppShell user={user} unread={unread} title="AImax">
      <DesktopOnly>
        <div className="space-y-5 fade-in">
          <header className="flex items-center gap-3">
            <div className="size-12 rounded-2xl bg-[var(--color-brand-dark)] grid place-items-center text-white">
              <Sparkles className="size-6" />
            </div>
            <div className="flex-1">
              <div className="font-display text-2xl font-semibold leading-tight">AImax</div>
              <div className="text-sm text-muted-foreground">Power directory + AI lead engine — BNI {bniTotal.toLocaleString()} · INC {incTotal.toLocaleString()}</div>
            </div>
          </header>

          <AimaxNav active="dashboard" />

          <div className="grid grid-cols-12 gap-5">
            <section className="col-span-12 lg:col-span-7">
              <IndiaMap counts={stateCounts} />
            </section>
            <section className="col-span-12 lg:col-span-5 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <StatTile icon={Globe} label="Total reach" value={totalReach.toLocaleString()} tone="dark" />
                <StatTile icon={Users} label="INC registered" value={incTotal.toLocaleString()} tone="primary" />
                <StatTile icon={BadgeCheck} label="BNI directory" value={bniTotal.toLocaleString()} tone="soft" />
              </div>

              <Card title="Top regions" icon={TrendingUp}>
                <ul className="divide-y">
                  {topRegions.map((r, i) => (
                    <li key={r.name} className="py-2 flex items-center gap-3">
                      <span className="size-6 rounded-full bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] text-xs font-semibold grid place-items-center">{i + 1}</span>
                      <span className="flex-1 truncate font-medium text-sm">{r.name}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{r.count.toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card title="Top cities" icon={MapPin}>
                <ul className="divide-y">
                  {topCities.map((c, i) => (
                    <li key={c.name} className="py-2 flex items-center gap-3">
                      <span className="size-6 rounded-full bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] text-xs font-semibold grid place-items-center">{i + 1}</span>
                      <span className="flex-1 truncate font-medium text-sm">{c.name}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{c.count.toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          </div>

          <section className="space-y-2">
            <div className="flex items-center gap-2">
              <Building2 className="size-5 text-[var(--color-brand-dark)]" />
              <h2 className="font-display text-lg font-semibold">Featured chapters</h2>
              <Link href="/bni" className="ml-auto text-xs text-[var(--color-brand-dark)] inline-flex items-center gap-1 hover:underline">
                Browse all <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div className="flex gap-3 overflow-x-auto no-scroll-bar pb-2">
              {featuredChapters.map(ch => (
                <Link
                  key={ch.slug}
                  href={`/bni?chapter=${encodeURIComponent(ch.name)}`}
                  className="shrink-0 w-56 rounded-2xl border bg-white p-4 hover:border-[var(--color-brand-primary)] hover:shadow-md transition"
                >
                  <div className="size-10 rounded-xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] mb-2">
                    <BadgeCheck className="size-5" />
                  </div>
                  <div className="font-semibold text-sm truncate">{ch.name}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{ch.count} members</div>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </DesktopOnly>
    </AppShell>
  );
}

function StatTile({ icon: Icon, label, value, tone }: { icon: any; label: string; value: string; tone: "dark" | "primary" | "soft" }) {
  const cls =
    tone === "dark" ? "bg-[var(--color-brand-dark)] text-white"
    : tone === "primary" ? "bg-[var(--color-brand-primary)] text-white"
    : "bg-white text-foreground border";
  return (
    <div className={`rounded-2xl p-4 ${cls}`}>
      <Icon className={`size-5 ${tone === "soft" ? "text-[var(--color-brand-dark)]" : "opacity-90"}`} />
      <div className={`text-[11px] uppercase tracking-wider mt-2 ${tone === "soft" ? "text-muted-foreground" : "opacity-80"}`}>{label}</div>
      <div className="text-xl font-bold leading-tight mt-0.5 tabular-nums">{value}</div>
    </div>
  );
}

function Card({ title, icon: Icon, children }: { title: string; icon: any; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-white p-4">
      <div className="flex items-center gap-2 mb-2">
        <Icon className="size-4 text-[var(--color-brand-dark)]" />
        <div className="font-semibold text-sm">{title}</div>
      </div>
      {children}
    </div>
  );
}
