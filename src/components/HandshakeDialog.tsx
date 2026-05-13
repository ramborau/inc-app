"use client";
import { useEffect, useMemo, useState } from "react";
import { Search, X, Check, Sparkles, Plus, ArrowLeft, ListPlus, Handshake as HandshakeIcon, Users, Heart, Compass, MessageCircle, PhoneCall, CalendarDays, ListChecks, Bot, Workflow, HeartHandshake, Hammer, Cog, Boxes, Factory, Pencil, Droplets, Truck, FileCheck, Mail, Lock, Zap, Clock, CalendarRange, MoonStar, Ban } from "lucide-react";
import { Button } from "./ui/button";
import {
  SCORE_PARAMS, OUTCOME_INFO,
  outcomeFor, type ParamKey, type Outcome,
} from "@/lib/handshake";
import { getOpportunityTags, type OpportunityTag } from "@/lib/ownerTags";
import { getWAGreetingSender } from "@/lib/wa";
import { initials, whatsappLink } from "@/lib/utils";
import { defaultWAGreeting } from "@/lib/wa";

// Map ownerTags.ts string icon names to actual Lucide components.
const TAG_ICON_MAP = {
  MessageCircle, Bot, Workflow, HeartHandshake, Hammer, Cog, Boxes, Factory, Pencil, Droplets, Truck, FileCheck,
} as const;
import { sfx } from "@/lib/sounds";
import { track } from "@/lib/track";
import { toast } from "./Toast";

type ReminderKind = "callback" | "meeting" | "todo";

const REMINDER_OPTIONS: { id: ReminderKind; label: string; hint: string; icon: any; verb: string }[] = [
  { id: "callback", label: "Follow-up call",  hint: "Reminder to phone them back",   icon: PhoneCall,    verb: "Call" },
  { id: "meeting",  label: "1-on-1 meeting",  hint: "Block time for a sit-down",     icon: CalendarDays, verb: "Meet" },
  { id: "todo",     label: "Follow-up todo",  hint: "Anything else to remember",     icon: ListChecks,   verb: "Follow up with" },
];

// Urgency presets for follow-up reminders. Map to remind_at offsets:
//   immediate → +2h, this_week → +3d, this_month → +14d, later → +30d, none → no reminder.
type FollowUpUrgency = "immediate" | "this_week" | "this_month" | "later" | "none";
const URGENCY_OPTIONS: { id: FollowUpUrgency; label: string; hint: string; icon: any; offsetHours: number | null }[] = [
  { id: "immediate",  label: "Immediate",  hint: "Within 2 hours",   icon: Zap,          offsetHours: 2 },
  { id: "this_week",  label: "This week",  hint: "In 3 days",        icon: Clock,        offsetHours: 24 * 3 },
  { id: "this_month", label: "This month", hint: "In 2 weeks",       icon: CalendarRange, offsetHours: 24 * 14 },
  { id: "later",      label: "Later",      hint: "In ~30 days",      icon: MoonStar,     offsetHours: 24 * 30 },
  { id: "none",       label: "No reminder",hint: "Just save",        icon: Ban,          offsetHours: null },
];

function urgencyToRemindAt(u: FollowUpUrgency): string | null {
  const opt = URGENCY_OPTIONS.find(o => o.id === u);
  if (!opt || opt.offsetHours == null) return null;
  return new Date(Date.now() + opt.offsetHours * 3600 * 1000).toISOString();
}
function urgencyToDate(u: FollowUpUrgency): string {
  const opt = URGENCY_OPTIONS.find(o => o.id === u);
  const hours = opt?.offsetHours ?? 24;
  return new Date(Date.now() + (hours || 24) * 3600 * 1000).toISOString().slice(0, 10);
}

type Picked = { id: string; name: string; company?: string; profession?: string; chapter_name?: string; profile_picture_url?: string; phone?: string };
type Kind = "giver" | "client" | "explore";

const KIND_ICONS: Record<Kind, { label: string; icon: any; color: string }> = {
  giver:   { label: "Giver",   icon: Heart,         color: "var(--color-brand-primary)" },
  client:  { label: "Client",  icon: HandshakeIcon, color: "var(--color-brand-dark)" },
  explore: { label: "Explore", icon: Compass,       color: "#7c3aed" },
};

export function HandshakeDialog({
  open, onOpenChange, initialContact, scannedCardId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialContact?: Picked | null;
  scannedCardId?: string | null;
}) {
  const [picked, setPicked] = useState<Picked[]>(initialContact ? [initialContact] : []);
  const [kind, setKind] = useState<Kind>("explore");
  const [tags, setTags] = useState<string[]>([]);
  // Resolve per-owner opportunity chips. setWAGreetingSender() registers the
  // current user in AppShell, so we can derive the user id from it.
  const senderProfile = getWAGreetingSender();
  const ownerTags: OpportunityTag[] = useMemo(() => getOpportunityTags(senderProfile?.id || null), [senderProfile?.id]);
  const [scores, setScores] = useState<Record<ParamKey, number>>({} as any);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setPicked(initialContact ? [initialContact] : []);
      setKind("explore"); setTags([]); setScores({} as any); setBusy(false);
      setPickerOpen(false); setActionsOpen(false);
    }
  }, [open, initialContact?.id]);

  const total = useMemo(() => Object.values(scores).reduce((s, v) => s + (v || 0), 0), [scores]);
  const maxTotal = SCORE_PARAMS.length * 5;
  const outcome: Outcome | null = total > 0 ? outcomeFor(total, maxTotal) : null;
  const allScored = SCORE_PARAMS.every(p => (scores[p.key] || 0) > 0);

  // Smart suggestions
  const [suggestions, setSuggestions] = useState<{ same_chapter: any[]; similar_business: any[] }>({ same_chapter: [], similar_business: [] });
  useEffect(() => {
    if (!picked.length) { setSuggestions({ same_chapter: [], similar_business: [] }); return; }
    const ids = picked.map(p => p.id).join(",");
    fetch(`/api/meetings/suggest?attendee_ids=${encodeURIComponent(ids)}`)
      .then(r => r.json()).then(d => setSuggestions({ same_chapter: d.same_chapter || [], similar_business: d.similar_business || [] }))
      .catch(() => {});
  }, [picked.map(p => p.id).join(",")]);

  function toggleTag(t: string) {
    setTags(cur => cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t]);
    sfx.tap();
  }
  function setScore(p: ParamKey, v: number) {
    setScores(s => ({ ...s, [p]: v }));
    sfx.tap();
  }

  async function commit({ reminders, waNow, urgency, sendThankYou }: { reminders: Set<ReminderKind>; waNow: boolean; urgency: FollowUpUrgency; sendThankYou: boolean }) {
    if (!picked.length) return;
    setBusy(true);
    try {
      const r = await fetch("/api/meetings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendee_ids: picked.map(p => p.id),
          scanned_card_id: scannedCardId || null,
          kind, tags, scores, notes: "",
        }),
      });
      if (!r.ok) throw new Error("save failed");
      sfx.ding();

      const target = picked[0];
      const remindAt = urgencyToRemindAt(urgency);
      const targetDate = urgencyToDate(urgency);
      let queued = 0;
      if (target) {
        for (const rkind of reminders) {
          const opt = REMINDER_OPTIONS.find(o => o.id === rkind);
          if (!opt) continue;
          fetch("/api/tasks", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind: rkind,
              title: `${opt.verb} ${target.name}`,
              attendee_id: target.id,
              date: targetDate,
              remind_at: remindAt,
            }),
          }).catch((e) => { console.warn("[handshake] task create failed", e); });
          queued++;
        }
      }

      // Fire thank-you email immediately if toggled on. Rahul-gated server-side;
      // a 403 here is expected for Sachin/Vrushasen and we surface a soft hint.
      let thankYouState: "sent" | "locked" | "skipped" | "failed" | null = null;
      if (sendThankYou && target) {
        try {
          const res = await fetch("/api/email/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              template: "thankYou",
              recipient: { attendeeId: target.id },
              activity: {
                date: new Date().toISOString().slice(0, 10),
                tags: tags,
                totalScore: total,
                opportunity: outcome ? OUTCOME_INFO[outcome]?.label : undefined,
              },
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok) thankYouState = "sent";
          else if (res.status === 403) thankYouState = "locked";
          else if (res.status === 503) thankYouState = "skipped";
          else { thankYouState = "failed"; console.warn("[handshake] thank-you send failed", data); }
        } catch (e) {
          thankYouState = "failed";
          console.warn("[handshake] thank-you send error", e);
        }
      }

      const outcomeLabel = outcome ? OUTCOME_INFO[outcome]?.label : "";
      const subParts = [
        `${picked.length} contact${picked.length > 1 ? "s" : ""}`,
        outcomeLabel,
        queued > 0 ? `${queued} reminder${queued > 1 ? "s" : ""} in Tasks` : "",
        thankYouState === "sent" ? "Thank-you email sent" :
        thankYouState === "locked" ? "Thank-you locked (Rahul-only)" :
        thankYouState === "skipped" ? "Thank-you skipped (no provider key)" :
        thankYouState === "failed" ? "Thank-you failed" : "",
      ].filter(Boolean);
      toast.ok("Meeting saved", subParts.join(" · "));

      if (waNow && target) {
        const phone = target.phone || "";
        if (phone) {
          track("wa", target.id, { source: "handshake" });
          window.open(whatsappLink(phone, defaultWAGreeting(target, "meeting")), "_system");
        }
      }

      onOpenChange(false);
    } catch {
      toast.warn("Could not save", "Try again");
    } finally { setBusy(false); }
  }

  if (!open) return null;


  // First picked is the "primary" — the header row + Give/Client/Explore reflect them.
  const head = picked[0];

  return (
    <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm grid place-items-end sm:place-items-center fade-in">
      <div className="relative w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-3xl drawer-enter overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top row — contact row when ≥1 picked, dashed pick-button when 0. X close lives inline. */}
        <div className="px-3 pt-3 pb-3 flex items-center gap-2 border-b">
          {picked.length === 0 ? (
            <button onClick={() => setPickerOpen(true)} className="flex-1 h-12 rounded-xl border border-dashed bg-white text-sm text-muted-foreground flex items-center justify-center gap-2 press">
              <Plus className="size-4" /> Pick contact(s)
            </button>
          ) : (
            <>
              <div className="size-11 rounded-full bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-sm overflow-hidden shrink-0">
                {head?.profile_picture_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={head.profile_picture_url} alt={head.name} loading="lazy" className="w-full h-full object-cover" />
                  : initials(head?.name || "")}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{head?.name}{picked.length > 1 ? <span className="text-xs text-muted-foreground font-normal"> +{picked.length - 1}</span> : null}</div>
                <div className="text-[11px] text-muted-foreground truncate">{head?.company || head?.profession}{head?.chapter_name ? ` · ${head.chapter_name}` : ""}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {(Object.keys(KIND_ICONS) as Kind[]).map(k => {
                  const I = KIND_ICONS[k].icon;
                  const on = kind === k;
                  return (
                    <button
                      key={k}
                      onClick={() => { setKind(k); sfx.tap(); }}
                      title={KIND_ICONS[k].label}
                      aria-label={KIND_ICONS[k].label}
                      className={`size-9 rounded-full grid place-items-center press border ${on ? "text-white shadow" : "bg-white text-muted-foreground hover:bg-[var(--color-brand-light)]/60"}`}
                      style={on ? { background: KIND_ICONS[k].color, borderColor: KIND_ICONS[k].color } : {}}
                    >
                      <I className={`size-4 ${on && k === "giver" ? "fill-current" : ""}`} />
                    </button>
                  );
                })}
                <button onClick={() => setPickerOpen(true)} className="size-9 rounded-full bg-white border grid place-items-center text-muted-foreground hover:bg-[var(--color-brand-light)]/60 press" aria-label="Pick more"><Users className="size-4" /></button>
              </div>
            </>
          )}
          <button onClick={() => onOpenChange(false)} className="size-9 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60 shrink-0" aria-label="Close"><X className="size-5" /></button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">

          {/* Smart suggestions */}
          {(suggestions.same_chapter.length + suggestions.similar_business.length) > 0 && (
            <div className="mx-4 rounded-2xl border border-[var(--color-brand-primary)]/40 bg-[var(--color-brand-bg)] p-3 space-y-1.5">
              <div className="text-xs font-semibold text-[var(--color-brand-dark)] flex items-center gap-1.5"><Sparkles className="size-3.5" /> Heads up, you've already met</div>
              {suggestions.same_chapter.slice(0, 3).map(s => (
                <div key={s.id} className="text-xs text-muted-foreground">
                  · {s.names.join(" + ")} from <b className="text-foreground">{s.matched_chapter}</b> · {s.outcome ? <span className="uppercase">{s.outcome}</span> : "logged"}
                </div>
              ))}
              {suggestions.similar_business.slice(0, 2).map(s => (
                <div key={s.id} className="text-xs text-muted-foreground">
                  · {s.names.join(" + ")} · similar business profile, {s.outcome ? <span className="uppercase">{s.outcome}</span> : "logged"}
                </div>
              ))}
            </div>
          )}

          {/* Opportunity tags — per-owner chips (Rahul/Sachin/Vrushasen have different sets) */}
          <div className="px-4 pt-3">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5 px-0.5">Tag this meeting</div>
            <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 py-1">
              {ownerTags.map(t => {
                const Icon = TAG_ICON_MAP[t.icon] || MessageCircle;
                const on = tags.includes(t.id);
                return (
                  <button
                    key={t.id}
                    onClick={() => toggleTag(t.id)}
                    aria-label={t.label}
                    title={t.description}
                    className={`shrink-0 w-[80px] py-2 rounded-2xl flex flex-col items-center justify-center gap-1 press transition-all ${on ? "bg-[var(--color-brand-primary)] text-white shadow-md scale-105" : "bg-[var(--color-brand-light)]/40 text-[var(--color-brand-dark)] hover:bg-[var(--color-brand-light)]"}`}
                  >
                    <Icon className="size-5" />
                    <span className="text-[10px] font-medium leading-none text-center px-1">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scoring — no boxes, separated by top borders */}
          <div className="mt-2">
            {SCORE_PARAMS.map((p, i) => {
              const ParamIcon = p.icon;
              const cur = scores[p.key] || 0;
              return (
                <div key={p.key} className={`px-4 py-3 ${i === 0 ? "border-t" : "border-t border-[var(--border)]"}`}>
                  <div className="flex items-center gap-2">
                    <ParamIcon className="size-4 text-[var(--color-brand-dark)]" />
                    <div className="text-sm font-medium flex-1">{p.label}</div>
                    {cur > 0 && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] font-semibold">{cur}/5 · {p.options[cur - 1].label}</span>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 mt-2">
                    {p.options.map(opt => {
                      const Icon = opt.icon;
                      const on = cur === opt.value;
                      return (
                        <button
                          key={opt.value}
                          onClick={() => setScore(p.key, opt.value)}
                          aria-label={opt.label}
                          className={`min-h-[64px] py-2 rounded-xl flex flex-col items-center justify-center gap-1 press transition-all ${on ? "bg-[var(--color-brand-primary)] text-white shadow" : "bg-[var(--color-brand-light)]/40 text-muted-foreground hover:bg-[var(--color-brand-light)]"}`}
                        >
                          <Icon className="size-5" />
                          <span className="text-[10px] font-medium leading-tight text-center px-0.5">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

        </div>

        {/* Floating outcome badge — bottom-left, hover/tap to reveal details */}
        {total > 0 && outcome && (() => {
          const info = OUTCOME_INFO[outcome];
          const Icon = info.icon;
          return (
            <div className="absolute left-3 bottom-[68px] z-10 group">
              <div
                className="size-11 rounded-full grid place-items-center text-white shadow-lg ring-2 ring-white press cursor-pointer transition-transform hover:scale-110"
                style={{ background: info.color }}
                title={`${info.label} · ${total}/${maxTotal}`}
                aria-label={info.label}
              >
                <Icon className="size-5" />
              </div>
              <div
                className="pointer-events-none absolute left-12 bottom-1/2 translate-y-1/2 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity whitespace-nowrap rounded-xl px-3 py-1.5 shadow-lg border-2"
                style={{ borderColor: info.color, background: "white", color: info.color }}
              >
                <div className="text-[10px] uppercase tracking-wider opacity-70 text-foreground">{info.range} · {total}/{maxTotal}</div>
                <div className="font-display text-sm font-semibold">{info.label}</div>
              </div>
            </div>
          );
        })()}

        {/* Footer — Save only (Close button removed per #4) */}
        <div className="px-4 py-3 border-t flex items-center gap-2" style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0), 12px)" }}>
          <Button onClick={() => setActionsOpen(true)} disabled={!picked.length || !allScored || busy} className="flex-1">
            {busy ? "Saving..." : <><ListPlus className="size-4" /> Save Meeting</>}
          </Button>
        </div>
      </div>

      <ContactPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        initialIds={picked.map(p => p.id)}
        onCommit={(items) => { setPicked(items); setPickerOpen(false); }}
      />

      <ReminderDrawer
        open={actionsOpen}
        onClose={() => setActionsOpen(false)}
        contactName={head?.name || ""}
        outboundLocked={senderProfile?.id !== "u_rahul"}
        onCommit={async (args) => { setActionsOpen(false); await commit(args); }}
        busy={busy}
      />
    </div>
  );
}

// Stable per-row key so empty-ID rows don't alias to the same Map key (which
// caused every row to look "selected" when only one was picked).
function rowKey(p: { id?: string; name?: string; company?: string }) {
  return p.id && p.id.length > 0 ? p.id : `${p.name || ""}|${p.company || ""}`;
}

// Full-screen multi-picker that returns the FULL list on Done.
// Tap a row → toggles its selection (visible by checkmark).
function ContactPicker({
  open, onClose, initialIds, onCommit,
}: {
  open: boolean;
  onClose: () => void;
  initialIds: string[];
  onCommit: (items: Picked[]) => void;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Picked[]>([]);
  const [met, setMet] = useState<Picked[]>([]);
  const [fav, setFav] = useState<Picked[]>([]);
  const [directory, setDirectory] = useState<Picked[]>([]);
  const [selected, setSelected] = useState<Map<string, Picked>>(new Map());

  // Reset on every open + load suggestions (already-met + favorited) AND a
  // directory fallback so the picker is useful even before any meeting history.
  useEffect(() => {
    if (!open) return;
    setQ("");
    setResults([]);
    setDirectory([]);

    const map = (a: any) => ({
      id: a.id, name: a.name, company: a.company, profession: a.profession,
      chapter_name: a.chapter_name, profile_picture_url: a.profile_picture_url,
      phone: a.phones?.[0]?.e164 || a.phone_primary?.e164 || "",
    });

    Promise.all([
      fetch("/api/contacts/suggested").then(r => r.json()).catch(() => ({})),
      fetch("/api/contacts/search?q=&limit=24").then(r => r.json()).catch(() => ({})),
    ]).then(([sug, dir]) => {
      const metList: Picked[] = (sug?.met || []).map(map);
      const favList: Picked[] = (sug?.favorited || []).map(map);
      const dirList: Picked[] = (dir?.attendees || []).map(map);
      setMet(metList);
      setFav(favList);
      // Don't repeat entries that are already shown in met/fav.
      const shownIds = new Set([...metList, ...favList].map(p => p.id));
      setDirectory(dirList.filter(p => !shownIds.has(p.id)));

      // Seed selected map from initialIds.
      const seed = new Map<string, Picked>();
      const initSet = new Set(initialIds.filter(id => id && id.length > 0));
      for (const p of [...metList, ...favList, ...dirList]) {
        if (initSet.has(p.id)) seed.set(rowKey(p), p);
      }
      setSelected(seed);
    }).catch(() => {
      setSelected(new Map());
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!q.trim()) { setResults([]); return; }
    const t = setTimeout(() => {
      fetch(`/api/contacts/search?q=${encodeURIComponent(q)}&limit=24`)
        .then(r => r.json())
        .then((d: any) => {
          const items: Picked[] = (d.attendees || []).map((a: any) => ({
            id: a.id, name: a.name, company: a.company, profession: a.profession,
            chapter_name: a.chapter_name, profile_picture_url: a.profile_picture_url,
            phone: a.phones?.[0]?.e164 || a.phone_primary?.e164 || "",
          }));
          setResults(items);
        }).catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [q, open]);

  function toggle(p: Picked) {
    sfx.tap();
    setSelected(curr => {
      const next = new Map(curr);
      const k = rowKey(p);
      if (next.has(k)) next.delete(k);
      else next.set(k, p);
      return next;
    });
  }

  function commit() {
    onCommit(Array.from(selected.values()));
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] bg-white flex flex-col fade-in" style={{ paddingTop: "env(safe-area-inset-top, 0)" }}>
      <div className="px-3 py-2 flex items-center gap-2 border-b">
        <button onClick={onClose} className="size-10 rounded-full grid place-items-center hover:bg-[var(--color-brand-light)]/60"><ArrowLeft className="size-5" /></button>
        <div className="font-display text-lg font-semibold">Pick contacts</div>
        <span className="text-xs text-muted-foreground ml-2">{selected.size} selected</span>
        <div className="flex-1" />
        <button onClick={commit} className="px-3 h-9 rounded-md bg-[var(--color-brand-primary)] text-white text-sm font-medium press">Done</button>
      </div>

      <div className="px-3 pt-2 pb-2 border-b">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <input
            autoFocus
            placeholder="Search INC contacts (more sources coming)…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="control-46 w-full rounded-xl border bg-white pl-10 pr-3 text-[15px] focus-ring"
          />
        </div>
        <div className="flex items-center gap-1.5 mt-2">
          <span className="chip" data-active={true}>INC</span>
          <span className="chip opacity-50" data-active={false} title="Coming soon">All BNI <span className="ml-1 text-[10px]">soon</span></span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0) + 12px)" }}>
        {q.trim() ? (
          <>
            {results.length === 0 && <div className="text-center text-sm text-muted-foreground py-12">No matches.</div>}
            <PickerSection items={results} selected={selected} initialIds={initialIds} onToggle={toggle} />
          </>
        ) : (
          <>
            {met.length > 0 && (
              <section className="space-y-1.5">
                <div className="text-xs uppercase tracking-wider text-muted-foreground px-1">Already met ({met.length})</div>
                <PickerSection items={met} selected={selected} initialIds={initialIds} onToggle={toggle} />
              </section>
            )}
            {fav.length > 0 && (
              <section className="space-y-1.5">
                <div className="text-xs uppercase tracking-wider text-muted-foreground px-1">Favorites ({fav.length})</div>
                <PickerSection items={fav} selected={selected} initialIds={initialIds} onToggle={toggle} />
              </section>
            )}
            {directory.length > 0 && (
              <section className="space-y-1.5">
                <div className="text-xs uppercase tracking-wider text-muted-foreground px-1">Directory ({directory.length})</div>
                <PickerSection items={directory} selected={selected} initialIds={initialIds} onToggle={toggle} />
              </section>
            )}
            {met.length === 0 && fav.length === 0 && directory.length === 0 && (
              <div className="text-center text-sm text-muted-foreground py-12">No contacts yet. Type to search.</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function PickerSection({ items, selected, onToggle }: { items: Picked[]; selected: Map<string, Picked>; initialIds?: string[]; onToggle: (p: Picked) => void }) {
  return (
    <div className="space-y-1.5">
      {items.map((r, idx) => {
        const k = rowKey(r);
        const on = selected.has(k);
        return (
          <button
            key={`${k}-${idx}`}
            onClick={() => onToggle(r)}
            className={`w-full flex items-center gap-3 rounded-xl border p-2.5 press ${on ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)]/40" : "bg-white"}`}
          >
            <div className="size-10 rounded-full bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-xs overflow-hidden">
              {r.profile_picture_url
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={r.profile_picture_url} alt={r.name} loading="lazy" className="w-full h-full object-cover" />
                : initials(r.name)}
            </div>
            <div className="flex-1 text-left min-w-0">
              <div className="font-medium truncate">{r.name}</div>
              <div className="text-xs text-muted-foreground truncate">{r.company || r.profession}{r.chapter_name ? ` · ${r.chapter_name}` : ""}</div>
            </div>
            <span className={`size-6 rounded-full grid place-items-center border ${on ? "bg-[var(--color-brand-primary)] border-[var(--color-brand-primary)] text-white" : "bg-white"}`}>
              {on && <Check className="size-3.5" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ReminderDrawer({ open, onClose, contactName, outboundLocked, onCommit, busy }: {
  open: boolean;
  onClose: () => void;
  contactName: string;
  outboundLocked: boolean;
  onCommit: (args: { reminders: Set<ReminderKind>; waNow: boolean; urgency: FollowUpUrgency; sendThankYou: boolean }) => Promise<void>;
  busy: boolean;
}) {
  const [reminders, setReminders] = useState<Set<ReminderKind>>(new Set());
  const [waNow, setWaNow] = useState(false);
  const [urgency, setUrgency] = useState<FollowUpUrgency>("this_week");
  // Default ON so the warm thank-you is opt-out, not opt-in. Locked accounts
  // can still see the toggle but the call will return 403; we surface that in toast.
  const [sendThankYou, setSendThankYou] = useState(true);
  useEffect(() => {
    if (open) {
      setReminders(new Set());
      setWaNow(false);
      setUrgency("this_week");
      setSendThankYou(!outboundLocked);
    }
  }, [open, outboundLocked]);

  if (!open) return null;
  const first = (contactName || "").split(" ")[0] || "them";
  const total = reminders.size + (waNow ? 1 : 0) + (sendThankYou ? 1 : 0);
  const showUrgency = reminders.size > 0;

  function toggle(k: ReminderKind) {
    sfx.tap();
    setReminders(curr => {
      const next = new Set(curr);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  }

  return (
    <div className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-sm grid place-items-end sm:place-items-center fade-in" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl drawer-enter overflow-hidden max-h-[85vh] flex flex-col">
        <div className="px-5 py-4 border-b">
          <div className="font-display text-lg font-semibold leading-tight">Wrap-up for {first}?</div>
          <div className="text-xs text-muted-foreground">Thank-you, reminders, urgency. All in one shot.</div>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Send-now actions */}
          <div className="space-y-2">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-1 flex items-center gap-1">
              Send now
              {outboundLocked && <span className="ml-auto flex items-center gap-1 text-amber-600"><Lock className="size-3" /> Rahul-only</span>}
            </div>
            <ReminderRow
              label="Thank-you email"
              hint={outboundLocked ? "Locked. Will skip server-side." : "Branded BotPe email, fires immediately"}
              icon={Mail}
              on={sendThankYou}
              onToggle={() => { sfx.tap(); setSendThankYou(v => !v); }}
              dim={outboundLocked}
            />
            <ReminderRow
              label="WhatsApp now"
              hint="Open WhatsApp with a ready-to-send opener"
              icon={MessageCircle}
              on={waNow}
              onToggle={() => { sfx.tap(); setWaNow(v => !v); }}
            />
          </div>

          {/* Reminders */}
          <div className="space-y-2 pt-1">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-1">Add to Tasks</div>
            {REMINDER_OPTIONS.map(opt => (
              <ReminderRow
                key={opt.id}
                label={opt.label}
                hint={opt.hint}
                icon={opt.icon}
                on={reminders.has(opt.id)}
                onToggle={() => toggle(opt.id)}
              />
            ))}
          </div>

          {/* Urgency — only shown when at least one reminder is selected */}
          {showUrgency && (
            <div className="space-y-2 pt-1">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-1">When to remind</div>
              <div className="grid grid-cols-5 gap-1.5">
                {URGENCY_OPTIONS.map(u => {
                  const Icon = u.icon;
                  const on = urgency === u.id;
                  return (
                    <button
                      key={u.id}
                      onClick={() => { sfx.tap(); setUrgency(u.id); }}
                      aria-label={u.label}
                      title={u.hint}
                      className={`min-h-[62px] py-2 rounded-xl flex flex-col items-center justify-center gap-1 press transition-all ${
                        on
                          ? "bg-[var(--color-brand-primary)] text-white shadow"
                          : "bg-[var(--color-brand-light)]/40 text-[var(--color-brand-dark)] hover:bg-[var(--color-brand-light)]"
                      }`}
                    >
                      <Icon className="size-4" />
                      <span className="text-[10px] font-medium leading-tight text-center px-0.5">{u.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <div className="px-4 py-3 border-t flex items-center gap-2" style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0), 12px)" }}>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onCommit({ reminders, waNow, urgency, sendThankYou })} className="flex-1" disabled={busy}>
            {busy ? "Saving..." : <><Check className="size-4" /> Save{total > 0 ? ` + ${total}` : ""}</>}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ReminderRow({ label, hint, icon: Icon, on, onToggle, dim }: {
  label: string; hint: string; icon: any; on: boolean; onToggle: () => void; dim?: boolean;
}) {
  return (
    <button
      onClick={onToggle}
      aria-pressed={on}
      className={`w-full flex items-center gap-3 rounded-2xl border p-3 press transition-all text-left ${
        on
          ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-primary)]/10"
          : "border-[var(--border)] bg-white hover:bg-[var(--color-brand-light)]/30"
      } ${dim ? "opacity-70" : ""}`}
    >
      <span className={`size-10 rounded-xl grid place-items-center shrink-0 ${
        on ? "bg-[var(--color-brand-primary)] text-white" : "bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]"
      }`}>
        <Icon className="size-5" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold leading-tight truncate">{label}</span>
        <span className="block text-[11px] text-muted-foreground truncate">{hint}</span>
      </span>
      <span className={`size-6 rounded-full grid place-items-center border shrink-0 ${
        on ? "bg-[var(--color-brand-primary)] border-[var(--color-brand-primary)] text-white" : "bg-white border-[var(--border)]"
      }`}>
        {on && <Check className="size-3.5" />}
      </span>
    </button>
  );
}
