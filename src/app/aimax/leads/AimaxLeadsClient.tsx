"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DesktopOnly } from "@/components/aimax/DesktopOnly";
import { AimaxNav } from "../AimaxNav";
import { Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Bot, Sparkles, Target, Users,
  Bookmark, HeartHandshake, Loader2, Star,
} from "lucide-react";
import { whatsappLink } from "@/lib/utils";
import { useToast } from "@/components/Toast";
import { UnifiedContactCard, type UnifiedRow } from "@/components/UnifiedContactCard";
import { SortFilterBar } from "@/components/SortFilterBar";
import { getUserProfile } from "@/lib/userProfiles";

type IncRef = {
  id: string;
  name: string;
  profile_picture_url: string;
  chapter_name: string;
  city: string;
  phone_e164?: string;
};

type IntroPath =
  | { kind: "same_chapter"; inc: IncRef }
  | { kind: "same_city"; inc: IncRef }
  | { kind: "same_state"; inc: IncRef }
  | { kind: "direct" }
  | { kind: "cold" };

type Lead = {
  id: string;
  name: string;
  company: string;
  profession: string;
  category: string;
  chapter_name: string;
  chapter_slug: string;
  city: string;
  state: string;
  region: string;
  profile_picture_url: string;
  is_director: boolean;
  has_phone: boolean;
  phone_e164?: string;
  score: number;
  why: string;
  intro_path: IntroPath;
  group: "jaipur" | "nearby_warm_intro" | "rest";
  zone: string;
};

type Totals = {
  pool_size: number;
  jaipur_count: number;
  nearby_warm_count: number;
  total_returned: number;
};

type LeadsResponse = {
  totals: Totals;
  leads: Lead[];
  used_ai: boolean;
};

const CACHE_PREFIX = "aimax:leads:v2:";

const SORT_OPTIONS = [
  { value: "score_desc", label: "Score (default)" },
  { value: "score_asc", label: "Score asc" },
  { value: "name_asc", label: "Name A→Z" },
  { value: "chapter", label: "Chapter" },
];

function sortLeads(arr: Lead[], sort: string): Lead[] {
  const out = [...arr];
  switch (sort) {
    case "score_asc": out.sort((a, b) => a.score - b.score); break;
    case "name_asc": out.sort((a, b) => a.name.localeCompare(b.name)); break;
    case "chapter": out.sort((a, b) => (a.chapter_name || "").localeCompare(b.chapter_name || "")); break;
    default: out.sort((a, b) => b.score - a.score); break;
  }
  return out;
}

export function AimaxLeadsClient({
  user, unread, about,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  unread: number;
  about: string;
}) {
  const { show } = useToast();
  const profile = useMemo(() => getUserProfile(user.id), [user.id]);
  const PROMPT_CHIPS = profile.promptChips;
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [usedAi, setUsedAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [favIds, setFavIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [sort, setSort] = useState("score_desc");
  const lastGoalRef = useRef<string>("");

  // Load existing favorites once.
  useEffect(() => {
    fetch("/api/shortlist")
      .then(r => r.json())
      .then(d => { if (Array.isArray(d?.list)) setFavIds(new Set(d.list)); })
      .catch(() => {});
  }, []);

  // Hydrate last cached goal (default to "" so user picks fresh chip).
  useEffect(() => {
    try {
      const lastKey = sessionStorage.getItem(`${CACHE_PREFIX}lastKey`);
      if (lastKey) {
        const cached = sessionStorage.getItem(lastKey);
        if (cached) {
          const j = JSON.parse(cached) as LeadsResponse & { goal: string };
          if (Array.isArray(j?.leads) && j.leads.length) {
            setLeads(j.leads);
            setTotals(j.totals);
            setUsedAi(!!j.used_ai);
            setGoal(j.goal || "");
            lastGoalRef.current = j.goal || "";
          }
        }
      }
    } catch { /* ignore */ }
  }, []);

  async function generate(goalOverride?: string) {
    const g = (goalOverride !== undefined ? goalOverride : goal).trim();
    if (goalOverride !== undefined) setGoal(goalOverride);
    setBusy(true);
    setError(null);
    const cacheKey = `${CACHE_PREFIX}${g.toLowerCase() || "_default"}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const j = JSON.parse(cached) as LeadsResponse & { goal: string };
        if (Array.isArray(j?.leads) && j.leads.length) {
          setLeads(j.leads);
          setTotals(j.totals);
          setUsedAi(!!j.used_ai);
          lastGoalRef.current = g;
          setBusy(false);
          return;
        }
      }
    } catch { /* ignore */ }
    try {
      const r = await fetch("/api/aimax/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: g, limit: 60 }),
      });
      const d: any = await r.json();
      if (!r.ok) throw new Error(d?.error || "Failed");
      const out: LeadsResponse = { leads: d.leads || [], totals: d.totals || null, used_ai: !!d.used_ai };
      setLeads(out.leads);
      setTotals(out.totals);
      setUsedAi(out.used_ai);
      lastGoalRef.current = g;
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({ ...out, goal: g }));
        sessionStorage.setItem(`${CACHE_PREFIX}lastKey`, cacheKey);
      } catch { /* ignore */ }
    } catch (e: any) {
      setError(e?.message || "Failed");
      show({ kind: "warn", title: "Lead gen failed", body: e?.message || "Try again." });
    } finally {
      setBusy(false);
    }
  }

  function onChip(p: string) {
    setGoal(p);
    generate(p);
  }

  async function toggleFavorite(id: string) {
    // Optimistic update.
    setFavIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
    try {
      const r = await fetch("/api/shortlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendee_id: id }),
      });
      const d: any = await r.json();
      if (Array.isArray(d?.list)) setFavIds(new Set(d.list));
    } catch {
      show({ kind: "warn", title: "Couldn't save favorite" });
    }
  }

  async function saveLead(lead: Lead) {
    if (savedIds.has(lead.id)) {
      show({ kind: "info", title: "Already saved" });
      return;
    }
    setSavedIds(prev => { const n = new Set(prev); n.add(lead.id); return n; });
    try {
      await fetch("/api/aimax/saved-filters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `Lead: ${lead.name}`,
          filters: { lead_id: lead.id, goal: lastGoalRef.current, score: lead.score, chapter: lead.chapter_name, city: lead.city },
        }),
      });
      show({ kind: "ok", title: "Saved.", body: lead.name });
    } catch {
      show({ kind: "warn", title: "Couldn't save lead" });
    }
  }

  async function favoriteAllJaipur() {
    const ids = leads.filter(l => l.group === "jaipur").map(l => l.id);
    if (!ids.length) return;
    setBulkBusy(true);
    try {
      const r = await fetch("/api/shortlist/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendee_ids: ids }),
      });
      const d: any = await r.json();
      if (!r.ok) throw new Error(d?.error || "Failed");
      if (Array.isArray(d?.list)) setFavIds(new Set(d.list));
      show({ kind: "ok", title: `Done — ${d.added ?? ids.length} favorited`, body: d.skipped ? `${d.skipped} were already saved` : undefined });
    } catch (e: any) {
      show({ kind: "warn", title: "Bulk favorite failed", body: e?.message });
    } finally {
      setBulkBusy(false);
    }
  }

  const grouped = useMemo(() => {
    const j = sortLeads(leads.filter(l => l.group === "jaipur"), sort);
    const w = sortLeads(leads.filter(l => l.group === "nearby_warm_intro"), sort);
    const r = sortLeads(leads.filter(l => l.group === "rest"), sort);
    return { j, w, r };
  }, [leads, sort]);

  const hasResults = leads.length > 0;

  return (
    <AppShell user={user} unread={unread} title="AImax · Leads">
      <DesktopOnly>
        <div className="space-y-5 fade-in">
          <AimaxNav active="leads" />

          <header className="rounded-3xl border bg-gradient-to-br from-[var(--color-brand-dark)] to-[var(--color-brand-alt)] text-white p-6">
            <div className="flex items-center gap-3 mb-2">
              <div className="size-11 rounded-2xl bg-white/15 grid place-items-center">
                <Bot className="size-6" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-2xl font-semibold leading-tight">Leads from Jaipur + the north belt</div>
                <div className="text-sm opacity-90">{profile.business || "Your"}-tuned ranker · warm intros via 700+ INC delegates · re-polished by Gemini.</div>
              </div>
              <div className="ml-auto hidden xl:flex items-center gap-1.5 text-xs">
                <Sparkles className="size-3.5" /> {usedAi ? "Gemini polish ON" : "Deterministic only"}
              </div>
            </div>
            {totals && (
              <div className="mt-3 text-[13px] opacity-95 flex flex-wrap gap-x-4 gap-y-1">
                <span><b>{totals.pool_size}</b> considered</span>
                <span>·</span>
                <span><b>{totals.total_returned}</b> qualified</span>
                <span>·</span>
                <span><b>{totals.jaipur_count}</b> from Jaipur</span>
                <span>·</span>
                <span><b>{totals.nearby_warm_count}</b> warm intros</span>
              </div>
            )}
          </header>

          <div className="grid grid-cols-12 gap-4">
            <aside className="col-span-12 lg:col-span-4 space-y-3">
              <div className="rounded-2xl border bg-white p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Target className="size-5 text-[var(--color-brand-dark)]" />
                  <div className="font-semibold">Your {profile.business || ""} profile</div>
                </div>
                <div className="text-xs text-muted-foreground rounded-xl bg-[var(--color-brand-light)]/40 p-3 leading-relaxed max-h-40 overflow-y-auto">
                  {about || "(empty — add it from /me to improve matches)"}
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Lead-gen goal</div>
                  <Textarea
                    rows={3}
                    placeholder="e.g. WhatsApp marketing buyers in Jaipur"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                  />
                </div>
                <Button className="w-full" onClick={() => generate()} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                  {busy ? "Generating…" : hasResults ? "Regenerate leads" : "Generate leads"}
                </Button>
                {error && <div className="text-xs text-red-600">{error}</div>}
              </div>

              <div className="rounded-2xl border bg-white p-4 space-y-2">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Intro-path legend</div>
                <Legend dot="bg-[var(--color-brand-primary)]" label="Same chapter — warm intro" />
                <Legend dot="bg-blue-500" label="Same city — soft intro" />
                <Legend dot="bg-slate-400" label="Same state — cold intro" />
                <Legend dot="bg-amber-500" label="Direct — Jaipur outreach" />
                <Legend dot="bg-zinc-300" label="Cold — no INC overlap" />
              </div>
            </aside>

            <main className="col-span-12 lg:col-span-8 space-y-5">
              {/* Per-user prompt chip strip */}
              <div className="rounded-2xl border bg-white p-3">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2 px-1">Quick prompts ({profile.business || "your business"} focused)</div>
                <div className="flex flex-wrap gap-2">
                  {PROMPT_CHIPS.map(p => (
                    <button
                      key={p}
                      type="button"
                      className="chip pop press"
                      onClick={() => onChip(p)}
                      disabled={busy}
                      data-active={goal === p ? "true" : undefined}
                      title={p}
                    >
                      <Sparkles className="size-3.5 text-[var(--color-brand-dark)]" />
                      <span className="truncate max-w-[260px]">{p}</span>
                    </button>
                  ))}
                </div>
              </div>

              {busy && !hasResults && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
                </div>
              )}

              {!busy && !hasResults && !error && (
                <div className="rounded-3xl border bg-white p-10 text-center">
                  <Bot className="size-10 text-[var(--color-brand-dark)] mx-auto mb-3" />
                  <div className="font-display text-xl font-semibold mb-1">No leads yet</div>
                  <div className="text-sm text-muted-foreground">Tap a prompt chip above or type your own goal, then hit Generate.</div>
                </div>
              )}

              {hasResults && (
                <>
                  <SortFilterBar sortOptions={SORT_OPTIONS} value={sort} onChange={setSort} />

                  {/* Section 1: Jaipur */}
                  <Section
                    title="Jaipur — direct outreach"
                    subtitle={`${grouped.j.length} prospect${grouped.j.length === 1 ? "" : "s"} based in Jaipur`}
                    accent="bg-[var(--color-brand-primary)]"
                    rightSlot={grouped.j.length > 0 && (
                      <button
                        type="button"
                        className="press inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-brand-primary)] text-white px-3 py-1.5 text-xs font-medium disabled:opacity-60"
                        disabled={bulkBusy}
                        onClick={favoriteAllJaipur}
                      >
                        {bulkBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Star className="size-3.5" />}
                        Favorite all from Jaipur
                      </button>
                    )}
                  >
                    {grouped.j.length === 0
                      ? <EmptyRow text="No Jaipur prospects in this slice — broaden the goal or regenerate." />
                      : <CardGrid leads={grouped.j} favIds={favIds} savedIds={savedIds} onFav={toggleFavorite} onSave={saveLead} userName={user.first_name} businessLabel={profile.business} />}
                  </Section>

                  {/* Section 2: warm intros nearby */}
                  <Section
                    title="Warm intros — nearby with INC delegate in their chapter or city"
                    subtitle={`${grouped.w.length} prospect${grouped.w.length === 1 ? "" : "s"} reachable via an INC delegate`}
                    accent="bg-blue-500"
                  >
                    {grouped.w.length === 0
                      ? <EmptyRow text="No warm-intro overlaps in this batch." />
                      : <CardGrid leads={grouped.w} favIds={favIds} savedIds={savedIds} onFav={toggleFavorite} onSave={saveLead} userName={user.first_name} businessLabel={profile.business} />}
                  </Section>

                  {/* Section 3: rest */}
                  <Section
                    title="Other strong matches"
                    subtitle={`${grouped.r.length} additional north-belt prospect${grouped.r.length === 1 ? "" : "s"}`}
                    accent="bg-slate-400"
                  >
                    {grouped.r.length === 0
                      ? <EmptyRow text="No other matches in this slice." />
                      : <CardGrid leads={grouped.r} favIds={favIds} savedIds={savedIds} onFav={toggleFavorite} onSave={saveLead} userName={user.first_name} businessLabel={profile.business} />}
                  </Section>
                </>
              )}
            </main>
          </div>
        </div>
      </DesktopOnly>
    </AppShell>
  );
}

function Section({
  title, subtitle, accent, rightSlot, children,
}: {
  title: string; subtitle?: string; accent: string;
  rightSlot?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <span className={`size-2.5 rounded-full ${accent}`} />
        <div className="min-w-0">
          <div className="font-display text-lg font-semibold leading-tight">{title}</div>
          {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
        </div>
        {rightSlot && <div className="ml-auto">{rightSlot}</div>}
      </div>
      {children}
    </section>
  );
}

function EmptyRow({ text }: { text: string }) {
  return <div className="rounded-2xl border bg-white p-5 text-center text-sm text-muted-foreground">{text}</div>;
}

function CardGrid({
  leads, favIds, savedIds, onFav, onSave, userName, businessLabel,
}: {
  leads: Lead[];
  favIds: Set<string>;
  savedIds: Set<string>;
  onFav: (id: string) => void;
  onSave: (lead: Lead) => void;
  userName: string;
  businessLabel: string;
}) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
      {leads.map((l, i) => (
        <LeadCard
          key={l.id}
          idx={i + 1}
          lead={l}
          isFav={favIds.has(l.id)}
          isSaved={savedIds.has(l.id)}
          onFav={onFav}
          onSave={onSave}
          userName={userName}
          businessLabel={businessLabel}
        />
      ))}
    </div>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className={`size-2.5 rounded-full ${dot}`} />
      {label}
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="rounded-2xl border bg-white p-4 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="size-12 rounded-full bg-[var(--color-brand-light)]" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-2/3 bg-[var(--color-brand-light)] rounded" />
          <div className="h-2 w-1/2 bg-[var(--color-brand-light)] rounded" />
        </div>
        <div className="size-12 rounded-full bg-[var(--color-brand-light)]" />
      </div>
      <div className="h-2 w-full bg-[var(--color-brand-light)] rounded mt-4" />
      <div className="h-2 w-4/5 bg-[var(--color-brand-light)] rounded mt-2" />
      <div className="h-7 w-1/2 bg-[var(--color-brand-light)] rounded mt-3" />
    </div>
  );
}

function ScoreGauge({ score }: { score: number }) {
  const colour = score >= 80 ? "var(--color-brand-primary)" : score >= 60 ? "#f59e0b" : "#94a3b8";
  return (
    <div className="size-12 rounded-full grid place-items-center" style={{ background: `conic-gradient(${colour} ${score * 3.6}deg, #eef2ee 0)` }}>
      <div className="size-9 rounded-full bg-white grid place-items-center">
        <span className="text-xs font-bold tabular-nums">{score}</span>
      </div>
    </div>
  );
}

function IntroBadge({ intro }: { intro: IntroPath }) {
  if (intro.kind === "same_chapter") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] border border-[var(--color-brand-primary)]/40 px-2 py-0.5 text-[11px] font-medium">
        <span className="size-1.5 rounded-full bg-[var(--color-brand-primary)]" />
        Warm intro · {intro.inc.name} from {intro.inc.chapter_name}
      </span>
    );
  }
  if (intro.kind === "same_city") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 text-[11px] font-medium">
        <span className="size-1.5 rounded-full bg-blue-500" />
        Soft intro · {intro.inc.name} ({intro.inc.city})
      </span>
    );
  }
  if (intro.kind === "same_state") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 text-[11px] font-medium">
        <span className="size-1.5 rounded-full bg-slate-400" />
        Cold intro from {intro.inc.name}
      </span>
    );
  }
  if (intro.kind === "direct") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 text-[11px] font-medium">
        <span className="size-1.5 rounded-full bg-amber-500" />
        Direct call from Jaipur
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-50 text-zinc-600 border border-zinc-200 px-2 py-0.5 text-[11px] font-medium">
      <span className="size-1.5 rounded-full bg-zinc-300" />
      Cold reach
    </span>
  );
}

function LeadCard({
  idx, lead, isFav, isSaved, onFav, onSave, userName, businessLabel,
}: {
  idx: number; lead: Lead;
  isFav: boolean; isSaved: boolean;
  onFav: (id: string) => void;
  onSave: (lead: Lead) => void;
  userName: string;
  businessLabel: string;
}) {
  const intro = lead.intro_path;
  const incPhone = (intro as any).inc?.phone_e164 as string | undefined;
  const incName = (intro as any).inc?.name as string | undefined;
  const incChapter = (intro as any).inc?.chapter_name as string | undefined;

  const waIntro = (intro.kind === "same_chapter" || intro.kind === "same_city") && incPhone
    ? whatsappLink(incPhone, `Hey ${incName?.split(" ")[0] || "there"}, hope you're well — can you do a quick intro to ${lead.name} from ${incChapter || lead.chapter_name || "your network"}? I think ${businessLabel || "what we do"} could genuinely help them. Happy to share a 1-pager.`)
    : "";

  // Lead phone shape — `phone_e164` was provided directly by the API, so wire it
  // into the unified row so Call/WhatsApp work without a re-fetch.
  const phones = lead.phone_e164 ? [{ e164: lead.phone_e164, international: lead.phone_e164 }] : undefined;
  const row: UnifiedRow = {
    id: lead.id,
    name: lead.name,
    company: lead.company,
    profession: lead.profession,
    chapter_name: lead.chapter_name,
    city: lead.city,
    region: lead.region,
    profile_picture_url: lead.profile_picture_url,
    is_director: lead.is_director,
    has_phone: lead.has_phone,
    source: "bni",
    phones,
    phone_primary: lead.phone_e164 ? { e164: lead.phone_e164 } : null,
  };

  return (
    <div className="space-y-2 fade-in">
      <UnifiedContactCard
        row={row}
        rank={idx}
        isShortlisted={isFav}
        onShortlist={() => onFav(lead.id)}
      />
      <div className="rounded-2xl border bg-white p-3 space-y-2">
        <div className="flex items-start gap-2">
          <ScoreGauge score={lead.score} />
          <div className="flex-1 min-w-0">
            <IntroBadge intro={intro} />
            <div className="mt-1.5 text-xs text-foreground leading-relaxed border-l-2 border-[var(--color-brand-primary)] pl-2">
              {lead.why}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {waIntro && (
            <a
              href={waIntro}
              target="_blank"
              rel="noreferrer"
              className="press size-9 rounded-xl border border-[var(--color-brand-primary)]/40 bg-[var(--color-brand-light)] grid place-items-center hover:bg-[var(--color-brand-light)]/60 text-[var(--color-brand-dark)]"
              title={`Ask ${incName} for an intro`}
              aria-label="Ask INC delegate for intro"
            >
              <HeartHandshake className="size-4" />
            </a>
          )}
          <button
            type="button"
            onClick={() => onSave(lead)}
            className={`press size-9 rounded-xl border grid place-items-center ${isSaved ? "bg-[var(--color-brand-light)] border-[var(--color-brand-primary)] text-[var(--color-brand-dark)]" : "bg-white hover:bg-[var(--color-brand-light)]/60 text-[var(--color-brand-dark)]"}`}
            title="Save to filters"
            aria-label="Save lead"
            aria-pressed={isSaved}
          >
            <Bookmark className={`size-4 ${isSaved ? "fill-current" : ""}`} />
          </button>
          {(intro.kind === "same_chapter" || intro.kind === "same_city" || intro.kind === "same_state") && (
            <span className="ml-auto text-[10px] text-muted-foreground inline-flex items-center gap-1 truncate max-w-[160px]">
              <Users className="size-3" /> via {(intro as any).inc.name}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
