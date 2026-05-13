"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DesktopOnly } from "@/components/aimax/DesktopOnly";
import { AimaxNav } from "../AimaxNav";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, X, Save, Download, Send, Filter, BadgeCheck, Phone, Camera, ChevronDown, ChevronUp } from "lucide-react";
import { UnifiedContactCard, type UnifiedRow } from "@/components/UnifiedContactCard";
import { SortFilterBar } from "@/components/SortFilterBar";

type IdxRow = { id: string; name: string; co: string; pr: string; ch: string; cs: string; ci: string; rg: string; img: string; ph: boolean; dir: boolean };

type Meta = {
  chapters: { name: string; slug: string; count: number }[];
  regions: { name: string; count: number }[];
  cities: { name: string; count: number }[];
};

type Profession = { name: string; count: number };

type Filters = {
  states: string[];
  cities: string[];
  regions: string[];
  chapters: string[];
  professions: string[];
  hasPhone: boolean;
  hasPhoto: boolean;
  director: boolean;
  nameContains: string;
  companyContains: string;
  freeText: string;
  minMembers?: number;
  maxMembers?: number;
};

const PAGE = 60;

const SORT_OPTIONS = [
  { value: "relevance", label: "Relevance" },
  { value: "name_asc", label: "Name A→Z" },
  { value: "city_asc", label: "City A→Z" },
  { value: "chapter_asc", label: "Chapter A→Z" },
];

export function AimaxFiltersClient({
  user, unread, meta, states, professions,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  unread: number;
  meta: Meta;
  states: string[];
  professions: Profession[];
}) {
  const [filters, setFilters] = useState<Filters>({
    states: [], cities: [], regions: [], chapters: [], professions: [],
    hasPhone: false, hasPhoto: false, director: false,
    nameContains: "", companyContains: "", freeText: "",
  });
  const [results, setResults] = useState<IdxRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [savedName, setSavedName] = useState("");
  const [savedOk, setSavedOk] = useState<string | null>(null);
  const [shortlist, setShortlist] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState("relevance");

  useEffect(() => {
    fetch("/api/shortlist").then(r => r.json()).then(d => {
      if (Array.isArray(d?.list)) setShortlist(new Set(d.list));
    }).catch(() => {});
  }, []);

  async function toggleShortlist(id: string) {
    const has = shortlist.has(id);
    setShortlist(s => {
      const n = new Set(s);
      if (has) n.delete(id); else n.add(id);
      return n;
    });
    try {
      const r = await fetch("/api/shortlist", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendee_id: id }),
      });
      const d = await r.json();
      if (Array.isArray(d?.list)) setShortlist(new Set(d.list));
    } catch {}
  }

  const sortedResults = useMemo(() => {
    const arr = [...results];
    switch (sort) {
      case "name_asc": arr.sort((a, b) => a.name.localeCompare(b.name)); break;
      case "city_asc": arr.sort((a, b) => (a.ci || "").localeCompare(b.ci || "")); break;
      case "chapter_asc": arr.sort((a, b) => (a.ch || "").localeCompare(b.ch || "")); break;
      default: break;
    }
    return arr;
  }, [results, sort]);

  const debounce = useRef<any>(null);
  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => fetchPage(0, true), 250);
    return () => clearTimeout(debounce.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  async function fetchPage(off: number, replace: boolean) {
    setBusy(true);
    try {
      const r = await fetch("/api/aimax/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filters: { ...filters, offset: off, limit: PAGE } }),
      });
      const d = await r.json();
      setTotal(d.total || 0);
      setResults(prev => replace ? (d.members || []) : [...prev, ...(d.members || [])]);
      setOffset(off + (d.members?.length || 0));
    } finally { setBusy(false); }
  }

  function update<K extends keyof Filters>(k: K, v: Filters[K]) {
    setFilters(f => ({ ...f, [k]: v }));
  }
  function toggleArr(k: "states" | "cities" | "regions" | "chapters" | "professions", v: string) {
    setFilters(f => {
      const cur = new Set(f[k]);
      if (cur.has(v)) cur.delete(v); else cur.add(v);
      return { ...f, [k]: [...cur] };
    });
  }
  function clearAll() {
    setFilters({
      states: [], cities: [], regions: [], chapters: [], professions: [],
      hasPhone: false, hasPhoto: false, director: false,
      nameContains: "", companyContains: "", freeText: "",
    });
  }

  async function saveFilter() {
    const name = savedName.trim() || `Filter ${new Date().toLocaleString()}`;
    const r = await fetch("/api/aimax/saved-filters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, filters }),
    });
    if (r.ok) {
      setSavedOk(name);
      setSavedName("");
      setTimeout(() => setSavedOk(null), 2400);
    }
  }
  function exportCsv() {
    const params = new URLSearchParams();
    if (filters.states.length) params.set("states", filters.states.join(","));
    if (filters.cities.length) params.set("cities", filters.cities.join(","));
    if (filters.regions.length) params.set("regions", filters.regions.join(","));
    if (filters.chapters.length) params.set("chapters", filters.chapters.join(","));
    if (filters.professions.length) params.set("professions", filters.professions.join(","));
    if (filters.hasPhone) params.set("hasPhone", "1");
    if (filters.hasPhoto) params.set("hasPhoto", "1");
    if (filters.director) params.set("director", "1");
    if (filters.nameContains) params.set("nameContains", filters.nameContains);
    if (filters.companyContains) params.set("companyContains", filters.companyContains);
    if (filters.freeText) params.set("freeText", filters.freeText);
    if (typeof filters.minMembers === "number") params.set("minMembers", String(filters.minMembers));
    if (typeof filters.maxMembers === "number") params.set("maxMembers", String(filters.maxMembers));
    window.location.href = `/api/aimax/export?${params.toString()}`;
  }
  function sendToAi() {
    try { sessionStorage.setItem("aimax:filters", JSON.stringify(filters)); } catch {}
    window.location.href = "/aimax/leads?from=filters";
  }

  const activeCount = useMemo(() => {
    let n = 0;
    n += filters.states.length + filters.cities.length + filters.regions.length + filters.chapters.length + filters.professions.length;
    if (filters.hasPhone) n++;
    if (filters.hasPhoto) n++;
    if (filters.director) n++;
    if (filters.nameContains) n++;
    if (filters.companyContains) n++;
    if (filters.freeText) n++;
    if (typeof filters.minMembers === "number") n++;
    if (typeof filters.maxMembers === "number") n++;
    return n;
  }, [filters]);

  return (
    <AppShell user={user} unread={unread} title="AImax · Filters">
      <DesktopOnly>
        <div className="space-y-4 fade-in">
          <AimaxNav active="filters" />

          <div className="grid grid-cols-12 gap-4">
            <aside className="col-span-12 lg:col-span-4 xl:col-span-3 space-y-3">
              <div className="rounded-2xl border bg-white p-4 sticky top-[70px]">
                <div className="flex items-center gap-2 mb-3">
                  <Filter className="size-4 text-[var(--color-brand-dark)]" />
                  <div className="font-display text-base font-semibold flex-1">Power filters</div>
                  {activeCount > 0 && (
                    <button onClick={clearAll} className="text-[11px] text-muted-foreground underline">Clear all ({activeCount})</button>
                  )}
                </div>

                <div className="space-y-3 max-h-[68vh] overflow-y-auto pr-1">
                  <Field label="Free text">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input className="pl-10" placeholder="anything…" value={filters.freeText} onChange={(e) => update("freeText", e.target.value)} />
                    </div>
                  </Field>

                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Name contains">
                      <Input placeholder="e.g. Sharma" value={filters.nameContains} onChange={(e) => update("nameContains", e.target.value)} />
                    </Field>
                    <Field label="Company contains">
                      <Input placeholder="e.g. Infotech" value={filters.companyContains} onChange={(e) => update("companyContains", e.target.value)} />
                    </Field>
                  </div>

                  <Field label="State">
                    <MultiSelect
                      options={states.map(s => ({ value: s, label: s }))}
                      values={filters.states}
                      onToggle={(v) => toggleArr("states", v)}
                      placeholder="Pick states…"
                      typeahead
                    />
                  </Field>

                  <Field label="City">
                    <MultiSelect
                      options={meta.cities.slice(0, 250).map(c => ({ value: c.name, label: `${c.name} (${c.count})` }))}
                      values={filters.cities}
                      onToggle={(v) => toggleArr("cities", v)}
                      placeholder="Pick cities…"
                      typeahead
                    />
                  </Field>

                  <Field label="Region">
                    <MultiSelect
                      options={meta.regions.map(r => ({ value: r.name, label: `${r.name} (${r.count})` }))}
                      values={filters.regions}
                      onToggle={(v) => toggleArr("regions", v)}
                      placeholder="Pick regions…"
                      typeahead
                    />
                  </Field>

                  <Field label="Chapter">
                    <MultiSelect
                      options={[...meta.chapters].sort((a, b) => a.name.localeCompare(b.name)).map(c => ({ value: c.name, label: `${c.name} (${c.count})` }))}
                      values={filters.chapters}
                      onToggle={(v) => toggleArr("chapters", v)}
                      placeholder="Pick chapters…"
                      typeahead
                    />
                  </Field>

                  <Field label="Profession / category">
                    <MultiSelect
                      options={professions.map(p => ({ value: p.name, label: `${p.name} (${p.count})` }))}
                      values={filters.professions}
                      onToggle={(v) => toggleArr("professions", v)}
                      placeholder="Pick professions…"
                      typeahead
                    />
                  </Field>

                  <Field label="Chapter member count">
                    <div className="grid grid-cols-2 gap-2">
                      <Input type="number" placeholder="min" value={filters.minMembers ?? ""} onChange={(e) => update("minMembers", e.target.value ? Number(e.target.value) : undefined)} />
                      <Input type="number" placeholder="max" value={filters.maxMembers ?? ""} onChange={(e) => update("maxMembers", e.target.value ? Number(e.target.value) : undefined)} />
                    </div>
                  </Field>

                  <div className="space-y-1.5 pt-1">
                    <Toggle label="Has phone" icon={Phone} on={filters.hasPhone} onChange={(v) => update("hasPhone", v)} />
                    <Toggle label="Has profile picture" icon={Camera} on={filters.hasPhoto} onChange={(v) => update("hasPhoto", v)} />
                    <Toggle label="Director / leadership" icon={BadgeCheck} on={filters.director} onChange={(v) => update("director", v)} />
                  </div>
                </div>
              </div>
            </aside>

            <main className="col-span-12 lg:col-span-8 xl:col-span-9 space-y-3">
              <div className="rounded-2xl border bg-white p-3 flex items-center gap-3 flex-wrap">
                <div className="text-sm">
                  <span className="font-semibold tabular-nums">{total.toLocaleString()}</span>
                  <span className="text-muted-foreground"> matching members</span>
                  {busy && <span className="text-muted-foreground"> · refreshing…</span>}
                </div>
                <div className="ml-auto flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <Input className="!h-9 !min-h-9 w-44 text-xs" placeholder="Save as…" value={savedName} onChange={(e) => setSavedName(e.target.value)} />
                    <Button size="sm" variant="soft" onClick={saveFilter}><Save className="size-4" /> Save</Button>
                  </div>
                  <Button size="sm" variant="outline" onClick={exportCsv}><Download className="size-4" /> Export CSV</Button>
                  <Button size="sm" variant="dark" onClick={sendToAi}><Send className="size-4" /> Send to AI</Button>
                </div>
                {savedOk && <div className="text-xs text-[var(--color-brand-dark)] w-full">Saved “{savedOk}”.</div>}
              </div>

              {/* Active chips */}
              {activeCount > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {filters.states.map(v => <Chip key={`st-${v}`} label={`State: ${v}`} onClear={() => toggleArr("states", v)} />)}
                  {filters.cities.map(v => <Chip key={`ci-${v}`} label={`City: ${v}`} onClear={() => toggleArr("cities", v)} />)}
                  {filters.regions.map(v => <Chip key={`rg-${v}`} label={`Region: ${v}`} onClear={() => toggleArr("regions", v)} />)}
                  {filters.chapters.map(v => <Chip key={`ch-${v}`} label={`Chapter: ${v}`} onClear={() => toggleArr("chapters", v)} />)}
                  {filters.professions.map(v => <Chip key={`pr-${v}`} label={`Profession: ${v}`} onClear={() => toggleArr("professions", v)} />)}
                  {filters.hasPhone && <Chip label="Has phone" onClear={() => update("hasPhone", false)} />}
                  {filters.hasPhoto && <Chip label="Has photo" onClear={() => update("hasPhoto", false)} />}
                  {filters.director && <Chip label="Director" onClear={() => update("director", false)} />}
                  {filters.nameContains && <Chip label={`Name: ${filters.nameContains}`} onClear={() => update("nameContains", "")} />}
                  {filters.companyContains && <Chip label={`Company: ${filters.companyContains}`} onClear={() => update("companyContains", "")} />}
                  {filters.freeText && <Chip label={`Text: ${filters.freeText}`} onClear={() => update("freeText", "")} />}
                  {typeof filters.minMembers === "number" && <Chip label={`Min: ${filters.minMembers}`} onClear={() => update("minMembers", undefined)} />}
                  {typeof filters.maxMembers === "number" && <Chip label={`Max: ${filters.maxMembers}`} onClear={() => update("maxMembers", undefined)} />}
                </div>
              )}

              <SortFilterBar sortOptions={SORT_OPTIONS} value={sort} onChange={setSort} />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-2">
                {sortedResults.map(r => {
                  const row: UnifiedRow = {
                    id: r.id, name: r.name, company: r.co, profession: r.pr,
                    chapter_name: r.ch, city: r.ci, region: r.rg,
                    profile_picture_url: r.img, is_director: r.dir,
                    has_phone: r.ph, source: "bni",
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
              {!busy && results.length === 0 && (
                <div className="rounded-2xl border bg-white p-10 text-center text-sm text-muted-foreground">
                  No matching members. Adjust your filters.
                </div>
              )}
              {results.length < total && (
                <div className="flex justify-center">
                  <Button variant="outline" disabled={busy} onClick={() => fetchPage(offset, false)}>
                    {busy ? "Loading…" : `Load more (${(total - results.length).toLocaleString()} left)`}
                  </Button>
                </div>
              )}
            </main>
          </div>
        </div>
      </DesktopOnly>
    </AppShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      {children}
    </div>
  );
}

function Toggle({ label, icon: Icon, on, onChange }: { label: string; icon: any; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className={`w-full flex items-center gap-2 rounded-xl border px-3 py-2 text-sm text-left transition ${on ? "bg-[var(--color-brand-light)]/60 border-[var(--color-brand-primary)] text-[var(--color-brand-dark)]" : "bg-white hover:bg-[var(--color-brand-light)]/30"}`}
    >
      <Icon className="size-4" />
      <span className="flex-1">{label}</span>
      <span className={`size-4 rounded-full border-2 ${on ? "bg-[var(--color-brand-primary)] border-[var(--color-brand-primary)]" : "bg-white"}`} />
    </button>
  );
}

function Chip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] text-xs px-2.5 py-1 font-medium">
      {label}
      <button onClick={onClear} className="hover:bg-white/50 rounded-full size-4 grid place-items-center" aria-label="Remove">
        <X className="size-3" />
      </button>
    </span>
  );
}

function MultiSelect({ options, values, onToggle, placeholder, typeahead }: {
  options: { value: string; label: string }[];
  values: string[];
  onToggle: (v: string) => void;
  placeholder?: string;
  typeahead?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    if (!q) return options.slice(0, 80);
    const lq = q.toLowerCase();
    return options.filter(o => o.label.toLowerCase().includes(lq)).slice(0, 80);
  }, [options, q]);
  return (
    <div className="space-y-1">
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full rounded-xl border bg-white px-3 py-2 text-sm text-left flex items-center gap-2">
        <span className={`flex-1 truncate ${values.length ? "text-foreground" : "text-muted-foreground"}`}>
          {values.length ? `${values.length} selected` : (placeholder || "Pick…")}
        </span>
        {open ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
      </button>
      {open && (
        <div className="rounded-xl border bg-white p-2">
          {typeahead && (
            <div className="relative mb-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input className="!h-10 !min-h-10 pl-9 text-sm" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
            </div>
          )}
          <div className="max-h-64 overflow-y-auto space-y-0.5">
            {filtered.map(o => {
              const on = values.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => onToggle(o.value)}
                  className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-left ${on ? "bg-[var(--color-brand-light)]/70 text-[var(--color-brand-dark)]" : "hover:bg-[var(--color-brand-light)]/40"}`}
                >
                  <span className={`size-4 rounded border grid place-items-center ${on ? "bg-[var(--color-brand-primary)] border-[var(--color-brand-primary)]" : "border-muted-foreground/40"}`}>
                    {on && <span className="size-2 rounded-sm bg-white" />}
                  </span>
                  <span className="truncate">{o.label}</span>
                </button>
              );
            })}
            {filtered.length === 0 && <div className="text-xs text-muted-foreground p-2">No matches.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

