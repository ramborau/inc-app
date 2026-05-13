"use client";
import { AppShell } from "@/components/AppShell";
import { DesktopOnly } from "@/components/aimax/DesktopOnly";
import { AimaxNav } from "../AimaxNav";
import { TrendingUp, MapPin, Crown, Briefcase, BadgeCheck, Phone, Camera, Users, Activity } from "lucide-react";

type Item = { name: string; count: number };

export function AimaxStatsClient({
  user, unread, total, directors, members, withPhone, withPhoto,
  topRegions, topCities, topCategories, topChapters, stateBreakdown,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  unread: number;
  total: number;
  directors: number;
  members: number;
  withPhone: number;
  withPhoto: number;
  topRegions: Item[];
  topCities: Item[];
  topCategories: Item[];
  topChapters: Item[];
  stateBreakdown: Item[];
}) {
  return (
    <AppShell user={user} unread={unread} title="AImax · Stats">
      <DesktopOnly>
        <div className="space-y-5 fade-in">
          <AimaxNav active="stats" />

          <header className="flex items-center gap-3">
            <div className="size-12 rounded-2xl bg-[var(--color-brand-dark)] grid place-items-center text-white">
              <Activity className="size-6" />
            </div>
            <div>
              <div className="font-display text-2xl font-semibold leading-tight">INC statistics</div>
              <div className="text-sm text-muted-foreground">A quick view of registrations across regions, categories and chapters.</div>
            </div>
          </header>

          {/* Headline tiles */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Tile icon={Users} label="Registered" value={total} tone="dark" />
            <Tile icon={Crown} label="Directors" value={directors} tone="primary" />
            <Tile icon={BadgeCheck} label="Members" value={members} tone="soft" />
            <Tile icon={Phone} label="With phone" value={withPhone} tone="soft" />
          </div>

          {/* Bars grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <BarsCard title="Top regions" icon={TrendingUp} items={topRegions} />
            <BarsCard title="Top cities" icon={MapPin} items={topCities} />
            <BarsCard title="Top categories" icon={Briefcase} items={topCategories} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <BarsCard title="Top chapters" icon={BadgeCheck} items={topChapters} className="lg:col-span-2" />
            <div className="rounded-2xl border bg-white p-4">
              <div className="flex items-center gap-2 mb-3">
                <Camera className="size-4 text-[var(--color-brand-dark)]" />
                <div className="font-semibold">Profile completeness</div>
              </div>
              <CompletenessRow label="With phone" pct={total ? withPhone / total : 0} count={withPhone} />
              <CompletenessRow label="With photo" pct={total ? withPhoto / total : 0} count={withPhoto} />
              <CompletenessRow label="Directors" pct={total ? directors / total : 0} count={directors} />
            </div>
          </div>

          {/* State table */}
          <section className="rounded-2xl border bg-white p-4">
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="size-4 text-[var(--color-brand-dark)]" />
              <div className="font-display text-lg font-semibold">Per-state breakdown</div>
              <div className="ml-auto text-xs text-muted-foreground">{stateBreakdown.length} states</div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1.5">
              {stateBreakdown.map((s, i) => (
                <div key={s.name} className="flex items-center gap-2 text-sm py-1 border-b last:border-b-0">
                  <span className="size-5 rounded-full bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] text-[10px] font-bold grid place-items-center">{i + 1}</span>
                  <span className="flex-1 truncate">{s.name}</span>
                  <span className="font-semibold tabular-nums">{s.count.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </DesktopOnly>
    </AppShell>
  );
}

function Tile({ icon: Icon, label, value, tone }: { icon: any; label: string; value: number; tone: "dark" | "primary" | "soft" }) {
  const cls =
    tone === "dark" ? "bg-[var(--color-brand-dark)] text-white"
    : tone === "primary" ? "bg-[var(--color-brand-primary)] text-white"
    : "bg-white border text-foreground";
  return (
    <div className={`rounded-2xl p-4 ${cls}`}>
      <Icon className={`size-5 ${tone === "soft" ? "text-[var(--color-brand-dark)]" : "opacity-90"}`} />
      <div className={`text-[11px] uppercase tracking-wider mt-2 ${tone === "soft" ? "text-muted-foreground" : "opacity-80"}`}>{label}</div>
      <div className="text-2xl font-bold tabular-nums leading-tight">{value.toLocaleString()}</div>
    </div>
  );
}

function BarsCard({ title, icon: Icon, items, className }: { title: string; icon: any; items: Item[]; className?: string }) {
  const max = Math.max(1, ...items.map(i => i.count));
  return (
    <div className={`rounded-2xl border bg-white p-4 ${className || ""}`}>
      <div className="flex items-center gap-2 mb-3">
        <Icon className="size-4 text-[var(--color-brand-dark)]" />
        <div className="font-semibold">{title}</div>
      </div>
      <ul className="space-y-2">
        {items.map((it, i) => {
          const pct = (it.count / max) * 100;
          return (
            <li key={it.name} className="text-xs">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="size-5 rounded-full bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] text-[10px] font-bold grid place-items-center">{i + 1}</span>
                <span className="flex-1 truncate font-medium text-[12.5px]">{it.name}</span>
                <span className="text-muted-foreground tabular-nums">{it.count.toLocaleString()}</span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--color-brand-light)] overflow-hidden">
                <div
                  className="h-full bg-[var(--color-brand-primary)]"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </li>
          );
        })}
        {items.length === 0 && <li className="text-xs text-muted-foreground">No data.</li>}
      </ul>
    </div>
  );
}

function CompletenessRow({ label, pct, count }: { label: string; pct: number; count: number }) {
  const p = Math.round(pct * 100);
  return (
    <div className="text-xs mb-2">
      <div className="flex items-center gap-2 mb-1">
        <span className="flex-1">{label}</span>
        <span className="font-semibold tabular-nums">{p}%</span>
        <span className="text-muted-foreground tabular-nums">({count.toLocaleString()})</span>
      </div>
      <div className="h-2 rounded-full bg-[var(--color-brand-light)] overflow-hidden">
        <div className="h-full bg-[var(--color-brand-dark)]" style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}
