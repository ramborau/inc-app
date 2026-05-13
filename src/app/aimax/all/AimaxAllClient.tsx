"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DesktopOnly } from "@/components/aimax/DesktopOnly";
import { AimaxNav } from "../AimaxNav";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";
import { UnifiedContactCard, type UnifiedRow } from "@/components/UnifiedContactCard";
import { SortFilterBar } from "@/components/SortFilterBar";
import { Combobox } from "@/components/ui/combobox";

type IncRow = {
  id: string;
  name: string;
  company: string;
  designation: string;
  profession: string;
  category: string;
  chapter_name: string;
  city: string;
  state: string;
  region: string;
  profile_picture_url: string;
  is_director: boolean;
  phones: any[];
  phone_primary: any;
  source: "INC";
};

type BniRow = {
  id: string;
  name: string;
  co: string;
  pr: string;
  ch: string;
  cs: string;
  ci: string;
  rg: string;
  img: string;
  ph: boolean;
  dir: boolean;
  source: "BNI";
};

type Row = IncRow | BniRow;

const PAGE = 60;

const SORT_OPTIONS = [
  { value: "relevance", label: "Relevance" },
  { value: "name_asc", label: "Name A→Z" },
  { value: "name_desc", label: "Name Z→A" },
  { value: "inc_first", label: "INC first" },
  { value: "bni_first", label: "BNI first" },
  { value: "director", label: "Director first" },
];

export function AimaxAllClient({
  user, unread, bniMeta, incTotal, incCities, incChapters, citiesByState, chaptersByState, states, initialState,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  unread: number;
  bniMeta: { total: number; regions: { name: string; count: number }[]; cities: { name: string; count: number }[] };
  incTotal: number;
  incCities: string[];
  incChapters: string[];
  citiesByState?: Record<string, string[]>;
  chaptersByState?: Record<string, string[]>;
  states: string[];
  initialState?: string;
}) {
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [chapter, setChapter] = useState("");
  const [state, setState] = useState(initialState || "");
  const [scope, setScope] = useState<"all" | "inc" | "bni">("all");
  const [directorOnly, setDirectorOnly] = useState(false);
  const [bniRows, setBniRows] = useState<BniRow[]>([]);
  const [incRows, setIncRows] = useState<IncRow[]>([]);
  const [bniTotal, setBniTotal] = useState(0);
  const [incCount, setIncCount] = useState(0);
  const [bniOff, setBniOff] = useState(0);
  const [incOff, setIncOff] = useState(0);
  const [busy, setBusy] = useState(false);
  const [shortlist, setShortlist] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState("relevance");

  useEffect(() => {
    fetch("/api/shortlist").then(r => r.json()).then(d => {
      if (Array.isArray(d?.list)) setShortlist(new Set(d.list));
    }).catch(() => {});
  }, []);

  const debounce = useRef<any>(null);
  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => fetchAll(true), 200);
    return () => clearTimeout(debounce.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, city, chapter, state, scope, directorOnly]);

  async function fetchBni(off: number, replace: boolean) {
    if (scope === "inc") return;
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (city) params.set("city", city);
    if (chapter) params.set("chapter", chapter);
    if (directorOnly) params.set("director", "1");
    params.set("limit", String(PAGE));
    params.set("offset", String(off));
    const r = await fetch(`/api/bni/page?${params.toString()}`);
    const d = await r.json();
    setBniTotal(d.total || 0);
    const tagged: BniRow[] = (d.members || []).map((m: any) => ({ ...m, source: "BNI" as const }));
    setBniRows(prev => replace ? tagged : [...prev, ...tagged]);
    setBniOff(off + (d.members?.length || 0));
  }
  async function fetchInc(off: number, replace: boolean) {
    if (scope === "bni") return;
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (city) params.set("city", city);
    if (chapter) params.set("chapter", chapter);
    params.set("limit", String(PAGE));
    params.set("offset", String(off));
    const r = await fetch(`/api/contacts/page?${params.toString()}`);
    const d = await r.json();
    setIncCount(d.total || 0);
    let arr: IncRow[] = (d.attendees || []).map((a: any) => ({ ...a, source: "INC" as const }));
    if (state) arr = arr.filter(a => (a.state || "").toLowerCase() === state.toLowerCase());
    if (directorOnly) arr = arr.filter(a => a.is_director);
    setIncRows(prev => replace ? arr : [...prev, ...arr]);
    setIncOff(off + (d.attendees?.length || 0));
  }
  async function fetchAll(replace: boolean) {
    setBusy(true);
    try {
      if (replace) { setBniOff(0); setIncOff(0); }
      await Promise.all([
        fetchBni(replace ? 0 : bniOff, replace),
        fetchInc(replace ? 0 : incOff, replace),
      ]);
    } finally { setBusy(false); }
  }

  // INC-wins dedupe
  const merged: Row[] = useMemo(() => {
    const incKeys = new Set(incRows.map(a => `${a.name}|${a.company}`.toLowerCase()));
    const out: Row[] = [];
    if (scope !== "bni") out.push(...incRows);
    if (scope !== "inc") {
      for (const b of bniRows) {
        const k = `${b.name}|${b.co}`.toLowerCase();
        if (incKeys.has(k)) continue;
        out.push(b);
      }
    }
    return out;
  }, [incRows, bniRows, scope]);

  function toRowName(r: Row): string { return r.name; }
  function toRowDirector(r: Row): boolean { return r.source === "INC" ? r.is_director : r.dir; }

  const sortedMerged: Row[] = useMemo(() => {
    const arr = [...merged];
    switch (sort) {
      case "name_asc": arr.sort((a, b) => toRowName(a).localeCompare(toRowName(b))); break;
      case "name_desc": arr.sort((a, b) => toRowName(b).localeCompare(toRowName(a))); break;
      case "inc_first": arr.sort((a, b) => Number(b.source === "INC") - Number(a.source === "INC")); break;
      case "bni_first": arr.sort((a, b) => Number(b.source === "BNI") - Number(a.source === "BNI")); break;
      case "director": arr.sort((a, b) => Number(toRowDirector(b)) - Number(toRowDirector(a))); break;
      default: break;
    }
    return arr;
  }, [merged, sort]);

  const showTotal =
    scope === "inc" ? incCount :
    scope === "bni" ? bniTotal :
    incCount + bniTotal;

  // City + Chapter options depend on the selected State (INC). With no state
  // picked, fall back to the full BNI cities list (with counts) and INC chapters.
  const cityOptions = useMemo(() => {
    if (state && citiesByState?.[state]) {
      return citiesByState[state].map(c => ({ value: c, label: c }));
    }
    return bniMeta.cities.slice(0, 200).map(c => ({ value: c.name, label: `${c.name} (${c.count})` }));
  }, [state, citiesByState, bniMeta.cities]);

  const chapterOptions = useMemo(() => {
    if (state && chaptersByState?.[state]) {
      return chaptersByState[state].map(c => ({ value: c, label: c }));
    }
    return incChapters.slice(0, 400).map(c => ({ value: c, label: c }));
  }, [state, chaptersByState, incChapters]);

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

  function asUnifiedRow(r: Row): UnifiedRow {
    if (r.source === "INC") {
      const phones = (r.phones || []).filter((p: any) => p?.e164);
      return {
        id: r.id, name: r.name, company: r.company, profession: r.profession,
        chapter_name: r.chapter_name, city: r.city, region: r.region,
        profile_picture_url: r.profile_picture_url,
        is_director: r.is_director,
        has_phone: phones.length > 0 || !!r.phone_primary?.e164,
        source: "inc",
        phones, phone_primary: r.phone_primary,
      };
    }
    return {
      id: r.id, name: r.name, company: r.co, profession: r.pr,
      chapter_name: r.ch, city: r.ci, region: r.rg,
      profile_picture_url: r.img, is_director: r.dir,
      has_phone: r.ph, source: "bni",
    };
  }

  return (
    <AppShell user={user} unread={unread} title="AImax · All">
      <DesktopOnly>
        <div className="space-y-4 fade-in">
          <AimaxNav active="all" />

          <div className="flex items-center gap-2">
            <Pill on={scope === "all"} onClick={() => setScope("all")} label={`All (${(incCount + bniTotal).toLocaleString()})`} tone="dark" />
            <Pill on={scope === "inc"} onClick={() => setScope("inc")} label={`INC only (${incCount.toLocaleString()})`} tone="red" />
            <Pill on={scope === "bni"} onClick={() => setScope("bni")} label={`BNI only (${bniTotal.toLocaleString()})`} tone="primary" />
            <span className="ml-auto text-xs text-muted-foreground">
              {busy ? "Searching…" : `${showTotal.toLocaleString()} matching · INC wins on collisions`}
            </span>
          </div>

          <div className="grid grid-cols-12 gap-3">
            <aside className="col-span-12 lg:col-span-3 space-y-3">
              <Card>
                <Field label="Search">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                    <Input className="pl-10" placeholder="Name, company, profession…" value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                </Field>
                <Field label="State (INC)">
                  <Combobox
                    value={state}
                    onChange={(v) => { setState(v); setCity(""); setChapter(""); }}
                    options={states.map(s => ({ value: s, label: s }))}
                    placeholder="Pick a state"
                    emptyLabel="All states"
                    searchPlaceholder="Search state…"
                  />
                </Field>
                <Field label="City">
                  <Combobox
                    value={city}
                    onChange={setCity}
                    options={cityOptions}
                    placeholder="Pick a city"
                    emptyLabel="All cities"
                    searchPlaceholder="Search city…"
                  />
                </Field>
                <Field label="Chapter">
                  <Combobox
                    value={chapter}
                    onChange={setChapter}
                    options={chapterOptions}
                    placeholder="Pick a chapter"
                    emptyLabel="All chapters"
                    searchPlaceholder="Search chapter…"
                  />
                </Field>
                <label className="flex items-center gap-2 cursor-pointer text-sm">
                  <input type="checkbox" className="size-4" checked={directorOnly} onChange={(e) => setDirectorOnly(e.target.checked)} />
                  Director / leadership only
                </label>
              </Card>
              <div className="rounded-2xl border bg-[var(--color-brand-dark)] text-white p-4">
                <div className="text-[11px] uppercase tracking-wider opacity-80">Combined reach</div>
                <div className="text-2xl font-bold tabular-nums">{(incTotal + bniMeta.total).toLocaleString()}</div>
                <div className="text-xs opacity-90 mt-1">INC: {incTotal.toLocaleString()} · BNI: {bniMeta.total.toLocaleString()}</div>
              </div>
            </aside>

            <main className="col-span-12 lg:col-span-9">
              <SortFilterBar sortOptions={SORT_OPTIONS} value={sort} onChange={setSort} />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-2">
                {sortedMerged.map(r => {
                  const row = asUnifiedRow(r);
                  return (
                    <UnifiedContactCard
                      key={`${r.source}-${r.id}`}
                      row={row}
                      isShortlisted={shortlist.has(r.id)}
                      onShortlist={() => toggleShortlist(r.id)}
                    />
                  );
                })}
              </div>
              {!busy && merged.length === 0 && (
                <div className="rounded-2xl border bg-white p-10 text-center text-sm text-muted-foreground">No matches. Try clearing filters.</div>
              )}
              <div className="mt-4 flex justify-center">
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => fetchAll(false)}
                >
                  {busy ? "Loading…" : "Load more"}
                </Button>
              </div>
            </main>
          </div>
        </div>
      </DesktopOnly>
    </AppShell>
  );
}

function Pill({ on, onClick, label, tone }: { on: boolean; onClick: () => void; label: string; tone: "dark" | "primary" | "red" }) {
  const onCls =
    tone === "dark" ? "bg-[var(--color-brand-dark)] text-white"
    : tone === "primary" ? "bg-[var(--color-brand-primary)] text-white"
    : "bg-red-500 text-white";
  return (
    <button onClick={onClick} className={`rounded-full px-4 py-1.5 text-sm font-medium border transition ${on ? onCls : "bg-white hover:bg-[var(--color-brand-light)]/60"}`}>{label}</button>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border bg-white p-4 space-y-3">{children}</div>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      {children}
    </div>
  );
}
