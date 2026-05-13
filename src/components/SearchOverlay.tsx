"use client";
import { useEffect, useRef, useState } from "react";
import { Search, X, Users, Handshake, ListChecks, IdCard } from "lucide-react";
import Link from "next/link";
import { initials, fmtDateNumeric } from "@/lib/utils";

type Hit =
  | { kind: "contact"; id: string; title: string; subtitle?: string; image?: string }
  | { kind: "task";    id: string; title: string; subtitle?: string }
  | { kind: "meeting"; id: string; title: string; subtitle?: string }
  | { kind: "scan";    id: string; title: string; subtitle?: string };

export function SearchOverlay({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ contacts: Hit[]; tasks: Hit[]; meetings: Hit[]; scans: Hit[] }>({ contacts: [], tasks: [], meetings: [], scans: [] });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 80); else setQ(""); }, [open]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=10`);
        const d = await r.json();
        setHits({
          contacts: (d.contacts || []).map((a: any) => ({ kind: "contact", id: a.id, title: a.name, subtitle: a.company || a.profession || a.chapter_name, image: a.profile_picture_url })),
          tasks:    (d.tasks    || []).map((t: any) => ({ kind: "task",    id: t.id, title: t.title, subtitle: t.kind?.toUpperCase() })),
          meetings: (d.meetings || []).map((m: any) => ({ kind: "meeting", id: m.id, title: `${m.outcome?.toUpperCase() || ""} · ${m.kind || ""}`, subtitle: fmtDateNumeric(m.created_at) })),
          scans:    (d.scans    || []).map((s: any) => ({ kind: "scan",    id: s.id, title: s.name || "(scanned)", subtitle: s.company })),
        });
      } catch {}
    }, 180);
    return () => clearTimeout(t);
  }, [q, open]);

  if (!open) return null;
  const empty = !hits.contacts.length && !hits.tasks.length && !hits.meetings.length && !hits.scans.length;

  return (
    <div className="fixed inset-0 z-[95] bg-white flex flex-col fade-in" style={{ paddingTop: "env(safe-area-inset-top, 0)" }}>
      <div className="px-3 py-2 border-b flex items-center gap-2">
        <button onClick={() => onOpenChange(false)} className="size-10 rounded-full grid place-items-center hover:bg-[var(--color-brand-light)]/60" aria-label="Close"><X className="size-5" /></button>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search contacts, tasks, meetings…"
            className="control-46 w-full rounded-xl border bg-white pl-10 pr-3 text-[15px] focus-ring"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0) + 12px)" }}>
        {empty && q.length === 0 && <div className="text-center text-sm text-muted-foreground py-12">Type to search across contacts, tasks, meetings, scans.</div>}
        {empty && q.length > 0 && <div className="text-center text-sm text-muted-foreground py-12">No matches.</div>}

        <Section title="Contacts" icon={<Users className="size-4" />} hits={hits.contacts} renderHref={h => `/contacts/${encodeURIComponent(h.id)}`} onPick={() => onOpenChange(false)} />
        <Section title="Meetings" icon={<Handshake className="size-4" />} hits={hits.meetings} renderHref={() => `/tasks?tab=meetings`} onPick={() => onOpenChange(false)} />
        <Section title="Tasks"    icon={<ListChecks className="size-4" />} hits={hits.tasks}    renderHref={() => `/tasks?tab=todos`} onPick={() => onOpenChange(false)} />
        <Section title="Scanned"  icon={<IdCard className="size-4" />}  hits={hits.scans}    renderHref={() => `/scanned`} onPick={() => onOpenChange(false)} />
      </div>
    </div>
  );
}

function Section({ title, icon, hits, renderHref, onPick }: { title: string; icon: React.ReactNode; hits: Hit[]; renderHref: (h: Hit) => string; onPick: () => void }) {
  if (!hits.length) return null;
  return (
    <section className="space-y-1.5">
      <div className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">{icon}{title} · {hits.length}</div>
      <div className="space-y-1.5">
        {hits.map(h => (
          <Link key={`${h.kind}-${h.id}`} href={renderHref(h)} onClick={onPick} className="w-full flex items-center gap-3 rounded-xl border bg-white p-2.5 press hover:border-[var(--color-brand-primary)]">
            <div className="size-9 rounded-full bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-xs overflow-hidden">
              {("image" in h && h.image) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={h.image} alt={h.title} loading="lazy" className="w-full h-full object-cover" />
              ) : initials(h.title)}
            </div>
            <div className="flex-1 min-w-0 text-left">
              <div className="font-medium truncate">{h.title}</div>
              {h.subtitle && <div className="text-xs text-muted-foreground truncate">{h.subtitle}</div>}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
