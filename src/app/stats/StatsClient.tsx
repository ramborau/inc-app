"use client";
import { AppShell } from "@/components/AppShell";
import { BarChart3, Camera, IdCard, MessageCircle, Phone, Bookmark, Sparkles, Trophy } from "lucide-react";
import Link from "next/link";

type Counts = Record<string, number>;
type Team = { id: string; name: string; counts: Counts };

const KINDS: { key: string; label: string; icon: any }[] = [
  { key: "scan", label: "Scans", icon: IdCard },
  { key: "wa", label: "WhatsApp", icon: MessageCircle },
  { key: "call", label: "Calls", icon: Phone },
  { key: "selfie", label: "Selfies", icon: Camera },
  { key: "favorite", label: "Favorites", icon: Bookmark },
  { key: "image_generated", label: "Pixar", icon: Sparkles },
];

export default function StatsClient({ user, unread, me, teams }:
  { user: any; unread: number; me: { id: string; counts: Counts }; teams: Team[] }) {
  const myTotal = KINDS.reduce((n, k) => n + (me.counts[k.key] || 0), 0);

  // Find top performer per kind
  const topByKind: Record<string, Team | null> = {};
  for (const k of KINDS) {
    let top: Team | null = null;
    for (const t of teams) {
      if (!top || (t.counts[k.key] || 0) > (top.counts[k.key] || 0)) top = t;
    }
    topByKind[k.key] = top;
  }

  return (
    <AppShell user={user} unread={unread} title="Stats">
      <div className="space-y-3 fade-in">
        <div className="rounded-2xl border bg-[var(--color-brand-dark)] text-white p-5 flex items-center gap-4">
          <div className="size-14 rounded-2xl bg-white/10 grid place-items-center"><BarChart3 className="size-7" /></div>
          <div className="flex-1">
            <div className="text-xs uppercase tracking-wider text-white/70">Your activity</div>
            <div className="font-display text-3xl font-semibold">{myTotal}</div>
            <div className="text-xs text-white/70">total actions</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {KINDS.map(k => {
            const Icon = k.icon;
            const c = me.counts[k.key] || 0;
            return (
              <div key={k.key} className="rounded-2xl border bg-white p-3 flex flex-col items-center gap-1 text-center">
                <div className="size-9 rounded-xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)]"><Icon className="size-5" /></div>
                <div className="text-xs text-muted-foreground">{k.label}</div>
                <div className="font-display text-xl font-semibold">{c}</div>
              </div>
            );
          })}
        </div>

        <section className="space-y-2 pt-1">
          <div className="font-display text-lg font-semibold tracking-tight">Team comparison</div>
          <div className="rounded-2xl border bg-white overflow-hidden">
            <div className="grid grid-cols-[1fr_repeat(6,minmax(0,46px))] text-[11px] uppercase tracking-wider text-muted-foreground bg-[var(--color-brand-light)]/50 px-3 py-2 gap-1">
              <div>Member</div>
              {KINDS.map(k => <div key={k.key} className="text-right">{k.label.slice(0, 4)}</div>)}
            </div>
            <div className="divide-y">
              {teams.map(t => {
                const isMe = t.id === me.id;
                return (
                  <div key={t.id} className={`grid grid-cols-[1fr_repeat(6,minmax(0,46px))] gap-1 items-center px-3 py-2.5 ${isMe ? "bg-[var(--color-brand-light)]/40" : ""}`}>
                    <div className="font-medium truncate">{t.name}{isMe && <span className="text-xs text-muted-foreground ml-1">(you)</span>}</div>
                    {KINDS.map(k => (
                      <div key={k.key} className="text-right font-mono tabular-nums">{t.counts[k.key] || 0}</div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="space-y-2 pt-1">
          <div className="font-display text-lg font-semibold tracking-tight flex items-center gap-2">
            <Trophy className="size-5 text-[var(--color-brand-primary)]" />
            Leaderboard
          </div>
          <div className="grid grid-cols-2 gap-2">
            {KINDS.map(k => {
              const top = topByKind[k.key];
              const Icon = k.icon;
              return (
                <div key={k.key} className="rounded-2xl border bg-white p-3 flex items-center gap-3">
                  <div className="size-10 rounded-xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)]"><Icon className="size-5" /></div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-muted-foreground">{k.label}</div>
                    <div className="font-medium truncate">{top?.name || "—"}</div>
                  </div>
                  <div className="font-display text-xl font-semibold">{top?.counts[k.key] || 0}</div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="flex justify-end pt-2">
          <Link href="/me" className="text-sm text-[var(--color-brand-dark)] underline">Back to profile</Link>
        </div>
      </div>
    </AppShell>
  );
}
