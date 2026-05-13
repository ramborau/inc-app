"use client";
import { AppShell } from "@/components/AppShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Filter, X, BadgeCheck } from "lucide-react";
import { DirectoryTabs } from "@/components/DirectoryTabs";
import { UnifiedContactCard, type UnifiedRow } from "@/components/UnifiedContactCard";
import { SortFilterBar } from "@/components/SortFilterBar";
import { useEffect, useMemo, useRef, useState } from "react";

type IndexEntry = {
  id: string; name: string; co: string; pr: string; ch: string; cs: string;
  ci: string; rg: string; img: string; ph: boolean; dir: boolean;
};

type Meta = {
  total: number;
  chapters_count: number;
  regions: { name: string; count: number }[];
  cities: { name: string; count: number }[];
  chapters: { name: string; slug: string; count: number }[];
};

const PAGE = 60;

const SORT_OPTIONS = [
  { value: "best", label: "Best match" },
  { value: "name_asc", label: "Name A→Z" },
  { value: "name_desc", label: "Name Z→A" },
  { value: "director", label: "Director first" },
];

export function BniClient({
  user, unread, meta,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  unread: number;
  meta: Meta;
}) {
  const [q, setQ] = useState("");
  const [chapter, setChapter] = useState("");
  const [region, setRegion] = useState("");
  const [city, setCity] = useState("");
  const [directorOnly, setDirectorOnly] = useState(false);
  const [list, setList] = useState<IndexEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [shortlist, setShortlist] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState("best");

  // Load shortlist once.
  useEffect(() => {
    fetch("/api/shortlist").then(r => r.json()).then(d => {
      if (Array.isArray(d?.list)) setShortlist(new Set(d.list));
    }).catch(() => {});
  }, []);

  // Debounced fetch
  const debounce = useRef<any>(null);
  useEffect(() => {
    setOffset(0);
    setList([]);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => fetchPage(0, true), 200);
    return () => clearTimeout(debounce.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, chapter, region, city, directorOnly]);

  async function fetchPage(off: number, replace: boolean) {
    setBusy(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (chapter) params.set("chapter", chapter);
      if (region) params.set("region", region);
      if (city) params.set("city", city);
      if (directorOnly) params.set("director", "1");
      params.set("limit", String(PAGE));
      params.set("offset", String(off));
      const r = await fetch(`/api/bni/page?${params.toString()}`);
      const d = await r.json();
      setTotal(d.total || 0);
      setList(prev => replace ? d.members : [...prev, ...(d.members || [])]);
      setOffset(off + (d.members?.length || 0));
    } finally { setBusy(false); }
  }

  function clearFilters() {
    setChapter(""); setRegion(""); setCity(""); setDirectorOnly(false);
  }

  const activeFilterCount = useMemo(() => {
    return [chapter, region, city].filter(Boolean).length + (directorOnly ? 1 : 0);
  }, [chapter, region, city, directorOnly]);

  async function toggleShortlist(id: string) {
    const prev = shortlist.has(id);
    setShortlist(s => {
      const n = new Set(s);
      if (prev) n.delete(id); else n.add(id);
      return n;
    });
    try {
      const r = await fetch("/api/shortlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendee_id: id }),
      });
      const d = await r.json();
      if (Array.isArray(d?.list)) setShortlist(new Set(d.list));
    } catch {}
  }

  const sorted = useMemo(() => {
    const arr = [...list];
    switch (sort) {
      case "name_asc": arr.sort((a, b) => a.name.localeCompare(b.name)); break;
      case "name_desc": arr.sort((a, b) => b.name.localeCompare(a.name)); break;
      case "director": arr.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name)); break;
      default: break;
    }
    return arr;
  }, [list, sort]);

  return (
    <AppShell user={user} unread={unread} title="BNI">
      <div className="space-y-3 fade-in">
        <DirectoryTabs active="bni" />
        {/* Header strip */}
        <div className="rounded-2xl border bg-white p-3 flex items-center gap-3">
          <div className="size-10 rounded-xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)]">
            <BadgeCheck className="size-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-medium leading-tight">All BNI members</div>
            <div className="text-xs text-muted-foreground">{meta.total.toLocaleString()} profiles · {meta.chapters_count} chapters</div>
          </div>
          <Button onClick={() => setFiltersOpen(true)} variant="outline" size="sm" className="relative">
            <Filter className="size-4" /> Filter
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 size-4 rounded-full bg-[var(--color-brand-primary)] text-white text-[10px] grid place-items-center font-bold">{activeFilterCount}</span>
            )}
          </Button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input className="pl-10" placeholder="Search 71K BNI members by name, company, profession..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        {/* Active filter chips */}
        {activeFilterCount > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {chapter && <FilterChip label={chapter} onClear={() => setChapter("")} />}
            {region && <FilterChip label={region} onClear={() => setRegion("")} />}
            {city && <FilterChip label={city} onClear={() => setCity("")} />}
            {directorOnly && <FilterChip label="Directors only" onClear={() => setDirectorOnly(false)} />}
            <button onClick={clearFilters} className="text-xs text-muted-foreground underline">Clear all</button>
          </div>
        )}

        <SortFilterBar sortOptions={SORT_OPTIONS} value={sort} onChange={setSort} />

        {/* Result counter */}
        <div className="text-xs text-muted-foreground">
          {busy && offset === 0 ? "Searching…" : `${total.toLocaleString()} results`}
        </div>

        {/* Result grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {sorted.map(r => {
            const row: UnifiedRow = {
              id: r.id,
              name: r.name,
              company: r.co,
              profession: r.pr,
              chapter_name: r.ch,
              city: r.ci,
              region: r.rg,
              profile_picture_url: r.img,
              is_director: r.dir,
              has_phone: r.ph,
              source: "bni",
            };
            return (
              <UnifiedContactCard
                key={r.id}
                row={row}
                isShortlisted={shortlist.has(r.id)}
                onShortlist={() => toggleShortlist(r.id)}
              />
            );
          })}
        </div>

        {/* Empty state */}
        {!busy && list.length === 0 && (
          <div className="rounded-2xl border bg-white p-8 text-center text-sm text-muted-foreground">
            No matches. Try different keywords or clear filters.
          </div>
        )}

        {/* Load more */}
        {list.length < total && (
          <Button
            variant="outline"
            className="w-full"
            disabled={busy}
            onClick={() => fetchPage(offset, false)}
          >
            {busy ? "Loading…" : `Load more (${(total - list.length).toLocaleString()} left)`}
          </Button>
        )}
      </div>

      {/* Filter bottom-sheet */}
      {filtersOpen && (
        <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm grid place-items-end sm:place-items-center fade-in" onClick={() => setFiltersOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl drawer-enter overflow-hidden max-h-[88vh] flex flex-col">
            <div className="px-4 pt-3 pb-2 flex items-center gap-2 border-b">
              <div className="font-display text-lg font-semibold flex-1">Filter</div>
              <button onClick={() => setFiltersOpen(false)} className="size-9 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60"><X className="size-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <FilterSelect label={`Chapter (${meta.chapters.length})`} value={chapter} options={meta.chapters.map(c => ({ value: c.name, label: `${c.name} (${c.count})` }))} onChange={setChapter} />
              <FilterSelect label={`Region (${meta.regions.length})`} value={region} options={meta.regions.map(r => ({ value: r.name, label: `${r.name} (${r.count})` }))} onChange={setRegion} />
              <FilterSelect label={`City (${meta.cities.length})`} value={city} options={meta.cities.map(c => ({ value: c.name, label: `${c.name} (${c.count})` }))} onChange={setCity} />
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={directorOnly} onChange={(e) => setDirectorOnly(e.target.checked)} className="size-4" />
                <span className="text-sm">Directors / leadership only</span>
              </label>
            </div>
            <div className="px-4 py-3 border-t flex items-center gap-2" style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0), 12px)" }}>
              <Button variant="outline" onClick={clearFilters}>Clear</Button>
              <Button className="flex-1" onClick={() => setFiltersOpen(false)}>Apply</Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] text-xs px-2 py-1">
      {label}
      <button onClick={onClear} className="hover:bg-white/50 rounded-full size-4 grid place-items-center" aria-label="Clear">
        <X className="size-3" />
      </button>
    </span>
  );
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="control-46 w-full rounded-xl border bg-white px-3 text-sm">
        <option value="">All</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
