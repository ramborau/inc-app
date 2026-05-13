"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { ContactCard } from "@/components/ContactCard";
import { ShareDialog } from "@/components/ShareDialog";
import { WhatsAppDialog } from "@/components/WhatsAppDialog";
import { HandshakeDialog } from "@/components/HandshakeDialog";
import { Button } from "@/components/ui/button";
import { BottomDrawer, BottomDrawerContent, BottomDrawerHeader, BottomDrawerTitle } from "@/components/ui/bottom-drawer";
import { Sparkles, Search, LayoutList, Star, Bookmark, ArrowUpDown } from "lucide-react";
import { DirectoryTabs } from "@/components/DirectoryTabs";
import type { Attendee } from "@/lib/data";
import { GridSkeleton } from "@/components/Skeleton";

const CONTACTS_SORT = [
  { value: "best", label: "Best match" },
  { value: "name_asc", label: "Name A→Z" },
  { value: "name_desc", label: "Name Z→A" },
  { value: "director", label: "Director first" },
];

const PAGE_SIZE = 60;

export default function ContactsClient({
  user, initial, total, topMatchIds, shortlist, unread, cities, categories, chapters,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  initial: Attendee[];
  total: number;
  topMatchIds: string[];
  shortlist: string[];
  unread: number;
  cities: string[];
  categories: string[];
  chapters: string[];
}) {
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(qInput), 200);
    return () => clearTimeout(t);
  }, [qInput]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [city, setCity] = useState<string>("");
  const [category, setCategory] = useState<string>("");
  const [chapter, setChapter] = useState<string>("");
  const [view, setView] = useState<"all" | "top" | "shortlist">("all");

  const [list, setList] = useState<Attendee[]>(initial);
  const [serverTotal, setServerTotal] = useState<number>(total);
  const [loading, setLoading] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [shortIds, setShortIds] = useState<string[]>(shortlist);
  const [sort, setSort] = useState("best");
  // Per-session "fresh" seed: rotates the non-top-match members so repeat visits
  // don't show the same first 60 each load. Auto-seeded once per session.
  const [freshSeed] = useState<number>(() => {
    if (typeof window === "undefined") return 0;
    const today = new Date().toISOString().slice(0, 10);
    return hashStr(today + Math.floor(Math.random() * 1e6).toString());
  });
  const topMatchSet = useMemo(() => new Set(topMatchIds), [topMatchIds]);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const reqIdRef = useRef(0);

  // Whenever filters change, reset and refetch the first page.
  useEffect(() => {
    const id = ++reqIdRef.current;
    setReloading(true);
    const params = new URLSearchParams({ offset: "0", limit: "60", q, city, category, chapter, view });
    fetch(`/api/contacts/page?${params.toString()}`)
      .then(r => r.json())
      .then(d => {
        if (id !== reqIdRef.current) return;
        setList(d.attendees || []);
        setServerTotal(d.total ?? 0);
      })
      .finally(() => { if (id === reqIdRef.current) setReloading(false); });
  }, [q, city, category, chapter, view]);

  // Lazy-load next page on scroll near sentinel.
  useEffect(() => {
    const el = sentinelRef.current; if (!el) return;
    const obs = new IntersectionObserver(async (entries) => {
      const e = entries[0];
      if (!e.isIntersecting) return;
      if (loading || reloading) return;
      if (list.length >= serverTotal) return;
      setLoading(true);
      const params = new URLSearchParams({ offset: String(list.length), limit: String(PAGE_SIZE), q, city, category, chapter, view });
      try {
        const r = await fetch(`/api/contacts/page?${params.toString()}`);
        const d = await r.json();
        setList(cur => [...cur, ...(d.attendees || [])]);
        if (typeof d.total === "number") setServerTotal(d.total);
      } finally { setLoading(false); }
    }, { rootMargin: "600px" });
    obs.observe(el);
    return () => obs.disconnect();
  }, [list.length, serverTotal, loading, reloading, q, city, category, chapter, view]);

  const filtered = useMemo(() => {
    const base = view === "shortlist" ? list.filter(a => shortIds.includes(a.id)) : list;
    const arr = [...base];
    switch (sort) {
      case "name_asc": arr.sort((a, b) => a.name.localeCompare(b.name)); break;
      case "name_desc": arr.sort((a, b) => b.name.localeCompare(a.name)); break;
      case "director": arr.sort((a, b) => Number(b.is_director) - Number(a.is_director) || a.name.localeCompare(b.name)); break;
      default: {
        // "best" sort with fresh-rotation: keep starred top matches up top, then
        // deterministically shuffle the rest by freshSeed so repeat visitors see
        // different members each session.
        if (freshSeed && view === "all") {
          const topSet = new Set(topMatchIds);
          const tops: typeof arr = [];
          const rest: typeof arr = [];
          for (const a of arr) { (topSet.has(a.id) ? tops : rest).push(a); }
          shuffleInPlace(rest, freshSeed);
          return [...tops, ...rest];
        }
        break;
      }
    }
    return arr;
  }, [list, view, shortIds, sort, freshSeed, topMatchIds]);

  const [meetingFor, setMeetingFor] = useState<Attendee | null>(null);
  const [shareFor, setShareFor] = useState<Attendee | null>(null);
  const [waFor, setWaFor] = useState<Attendee | null>(null);

  async function toggleShort(id: string) {
    const r = await fetch("/api/shortlist", { method: "POST", body: JSON.stringify({ attendee_id: id }), headers: { "Content-Type": "application/json" } });
    const d = await r.json();
    setShortIds(d.list || shortIds);
  }

  // Open filter drawer when AppShell's floating Filter button dispatches the event.
  useEffect(() => {
    const open = () => setFilterOpen(true);
    window.addEventListener("inc:open-filters", open);
    return () => window.removeEventListener("inc:open-filters", open);
  }, []);

  return (
    <AppShell user={user} unread={unread} title="Contacts">
      <div className="space-y-3 fade-in">
        <DirectoryTabs active="inc" />
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <input
            placeholder="Search by name, company, profession..."
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            className="control-46 w-full rounded-xl border bg-white pl-10 pr-3 text-[15px] focus-ring"
          />
        </div>

        {/* One row: icon filter chips on left, Ask AI + sort on right */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar min-h-[46px]">
          <button
            onClick={() => setView("all")}
            className="chip pop min-h-[46px]"
            data-active={view === "all"}
            aria-label="All contacts"
            title="All"
          >
            <LayoutList className="size-4" />
            <span className="sr-only">All</span>
          </button>
          <button
            onClick={() => setView("top")}
            className="chip pop min-h-[46px]"
            data-active={view === "top"}
            aria-label="Best matches"
            title="Best matches"
          >
            <Star className="size-4" />
            <span className="sr-only">Best matches</span>
          </button>
          <button
            onClick={() => setView("shortlist")}
            className="chip pop min-h-[46px] gap-1"
            data-active={view === "shortlist"}
            aria-label={`Shortlist (${shortIds.length})`}
            title="Shortlist"
          >
            <Bookmark className="size-4" />
            {shortIds.length > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center leading-none">
                {shortIds.length > 99 ? "99+" : shortIds.length}
              </span>
            )}
          </button>
          <Link href="/ai" className="chip pop ml-auto min-h-[46px]" data-active={false}>
            <Sparkles className="size-4" /> Ask AI
          </Link>
          <div className="flex items-center gap-1.5 min-h-[46px]">
            <ArrowUpDown className="size-3.5 text-muted-foreground" />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="min-h-[46px] rounded-lg border bg-white px-2 text-xs focus-ring"
              aria-label="Sort"
            >
              {CONTACTS_SORT.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>

        {reloading && <GridSkeleton count={6} />}
        {!reloading && (
          <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((a) => {
              const rankInTop = topMatchIds.indexOf(a.id);
              return (
                <ContactCard
                  key={a.id || a.name + a.company}
                  a={a}
                  rank={rankInTop >= 0 ? rankInTop + 1 : undefined}
                  isShortlisted={shortIds.includes(a.id)}
                  onOpen={() => {}}
                  onShortlist={() => toggleShort(a.id)}
                  onMeeting={() => setMeetingFor(a)}
                  onShare={() => setShareFor(a)}
                  onWhatsApp={() => setWaFor(a)}
                />
              );
            })}
          </div>
        )}
        {loading && !reloading && <GridSkeleton count={3} />}
        {!loading && !reloading && list.length < serverTotal && (
          <div ref={sentinelRef} className="h-1" />
        )}
        {!reloading && filtered.length === 0 && <div className="text-center py-12 text-muted-foreground">No matches.</div>}
        {!loading && !reloading && list.length >= serverTotal && list.length > 0 && (
          <div className="text-center py-2 text-xs text-muted-foreground">{list.length} of {serverTotal} shown</div>
        )}
      </div>

      <HandshakeDialog
        open={!!meetingFor}
        onOpenChange={(v) => !v && setMeetingFor(null)}
        initialContact={meetingFor ? {
          id: meetingFor.id,
          name: meetingFor.name,
          company: meetingFor.company,
          profession: meetingFor.profession,
          chapter_name: meetingFor.chapter_name,
          profile_picture_url: meetingFor.profile_picture_url,
          phone: meetingFor.phones?.[0]?.e164 || meetingFor.phone_primary?.e164 || "",
        } : null}
      />
      <ShareDialog
        open={!!shareFor}
        onOpenChange={(v) => !v && setShareFor(null)}
        attendee={shareFor}
      />
      <WhatsAppDialog
        open={!!waFor}
        onOpenChange={(v) => !v && setWaFor(null)}
        attendee={waFor}
      />

      <BottomDrawer open={filterOpen} onOpenChange={setFilterOpen}>
        <BottomDrawerContent>
          <BottomDrawerHeader>
            <BottomDrawerTitle>Filters</BottomDrawerTitle>
          </BottomDrawerHeader>
          <div className="px-5 pt-3 pb-6 space-y-3">
            <FilterRow label="City">
              <select value={city} onChange={(e) => setCity(e.target.value)} className="control-46 w-full rounded-xl border bg-white px-3 text-sm focus-ring">
                <option value="">All cities</option>
                {cities.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </FilterRow>
            <FilterRow label="Category">
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="control-46 w-full rounded-xl border bg-white px-3 text-sm focus-ring">
                <option value="">All categories</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </FilterRow>
            <FilterRow label="Chapter">
              <select value={chapter} onChange={(e) => setChapter(e.target.value)} className="control-46 w-full rounded-xl border bg-white px-3 text-sm focus-ring">
                <option value="">All chapters</option>
                {chapters.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </FilterRow>
            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" onClick={() => { setCity(""); setCategory(""); setChapter(""); }}>Reset</Button>
              <Button variant="default" className="flex-1" onClick={() => setFilterOpen(false)}>Apply</Button>
            </div>
          </div>
        </BottomDrawerContent>
      </BottomDrawer>
    </AppShell>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      {children}
    </div>
  );
}

// Tiny string hash → 32-bit int (used as a stable shuffle seed).
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Seeded PRNG so the shuffle is stable per seed (lets us re-render without re-shuffling).
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(arr: T[], seed: number): void {
  const rnd = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}
