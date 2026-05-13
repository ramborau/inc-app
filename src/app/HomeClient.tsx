"use client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Sparkles, Plus, CalendarClock, ArrowRight, ListChecks, Heart, Handshake, BellRing, Check, X, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Attendee } from "@/lib/data";
import { isIncId } from "@/lib/data";
import type { Task, SharedContact } from "@/lib/db";
import { initials, fmtDate as fmtDateUtil, fmtRelative } from "@/lib/utils";
import { TaskDialog } from "@/components/TaskDialog";
import { ContactCard } from "@/components/ContactCard";
import { HandshakeDialog } from "@/components/HandshakeDialog";
import { ShareDialog } from "@/components/ShareDialog";
import { WhatsAppDialog } from "@/components/WhatsAppDialog";
import { ContactPopup } from "@/components/ContactPopup";

type MeetingItem = {
  id: string;
  outcome?: string;
  total_score?: number;
  kind?: string;
  tags?: string[];
  created_at: string;
  attendees: { id: string; name: string; profile_picture_url?: string; company?: string }[];
};

const fmtRel = fmtRelative;
const fmtDate = fmtDateUtil;
function fmtSlot(s?: string | null) {
  if (!s) return "";
  if (s === "morning") return "Morning";
  if (s === "afternoon") return "Afternoon";
  if (s === "evening") return "Evening";
  return s.toUpperCase();
}

export default function HomeClient({
  user, tasks, meetings, unread, suggested, sharedInbox,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  tasks: Task[];
  meetings: MeetingItem[];
  unread: number;
  suggested: Attendee[];
  sharedInbox: (SharedContact & { attendee: Attendee | null; from_name: string })[];
}) {
  const [openTask, setOpenTask] = useState<{ kind: "callback" | "meeting" | "todo"; attendee?: Attendee; title?: string } | null>(null);
  const [taskList, setTaskList] = useState(tasks);
  const [popupId, setPopupId] = useState<string | null>(null);

  // Latest 4 pending tasks across all kinds (any reminder/meeting/todo)
  const latestTasks = useMemo(() =>
    [...taskList].filter(t => !t.done)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(0, 4),
  [taskList]);

  async function toggleDone(id: string, done: boolean) {
    setTaskList(taskList.map(t => t.id === id ? { ...t, done: !done } : t));
    fetch(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ done: !done }), headers: { "Content-Type": "application/json" } });
  }

  return (
    <AppShell user={user} unread={unread} title="Home">
      <section className="space-y-2 pt-1 pb-2 fade-in">
        {/* Upcoming meetings + reminders */}
        <div className="flex items-center justify-between">
          <div className="font-display text-lg font-semibold tracking-tight flex items-center gap-2">
            <Handshake className="size-5 text-[var(--color-brand-dark)]" /> Upcoming
          </div>
          <Link href="/tasks?tab=meetings" className="text-sm text-[var(--color-brand-dark)]">All →</Link>
        </div>
        <div className="rounded-2xl border bg-white divide-y">
          {meetings.length === 0 && latestTasks.length === 0 && (
            <div className="text-sm text-muted-foreground p-4 text-center">No upcoming meetings or reminders. Tap the Scan button to log one.</div>
          )}
          {meetings.slice(0, 4).map(m => (
            <Link key={m.id} href="/tasks?tab=meetings" className="flex items-center gap-3 p-3 press hover:bg-[var(--color-brand-light)]/30">
              <div className="flex -space-x-2">
                {m.attendees.slice(0, 3).map((a, i) => (
                  <div key={`${a.id}-${i}`} className="size-9 rounded-full bg-[var(--color-brand-light)] border border-white grid place-items-center text-[var(--color-brand-dark)] font-semibold text-[11px] overflow-hidden">
                    {a.profile_picture_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={a.profile_picture_url} alt={a.name} loading="lazy" className="w-full h-full object-cover" />
                      : initials(a.name)}
                  </div>
                ))}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{m.attendees.map(a => a.name.split(" ")[0]).slice(0, 3).join(", ") || "Meeting"}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {(m.outcome || "").toUpperCase() || "LOGGED"} · {(m.kind || "").toUpperCase()} · {fmtRel(m.created_at)}
                </div>
              </div>
              {(m.tags || []).length > 0 && (
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-md bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]">{m.tags!.length} tag{m.tags!.length > 1 ? "s" : ""}</span>
              )}
              <ArrowRight className="size-4 text-muted-foreground" />
            </Link>
          ))}
        </div>

        {/* AI suggestions panel (#10) */}
        <AiSuggests onContactTap={setPopupId} />

        {/* Tasks list (4 latest) */}
        <div className="flex items-center justify-between pt-2">
          <div className="font-display text-lg font-semibold tracking-tight flex items-center gap-2">
            <ListChecks className="size-5 text-[var(--color-brand-dark)]" /> Tasks
          </div>
          <div className="flex items-center gap-1.5">
            <Button onClick={() => setOpenTask({ kind: "todo", title: "" })} variant="default" size="iconSm" title="New task"><Plus className="size-4" /></Button>
            <Link href="/tasks?tab=todos" className="text-sm text-[var(--color-brand-dark)]">All →</Link>
          </div>
        </div>
        <div className="rounded-2xl border bg-white">
          {latestTasks.length === 0 && (
            <div className="text-sm text-muted-foreground p-4 text-center">All clear — no pending tasks.</div>
          )}
          <div className="divide-y">
            {latestTasks.map(t => {
              const aid = t.attendee_id || null;
              return (
                <div key={t.id} className="px-3 py-2.5 flex items-center gap-3">
                  <button onClick={() => toggleDone(t.id, t.done)} className={`size-6 rounded-md grid place-items-center border shrink-0 press ${t.done ? "bg-[var(--color-brand-primary)] border-[var(--color-brand-primary)]" : "bg-white"}`} aria-label="Toggle done">
                    {t.done && <span className="text-white text-xs">✓</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => aid && setPopupId(aid)}
                    disabled={!aid}
                    className="flex-1 min-w-0 text-left disabled:cursor-default press rounded-md -mx-1 px-1 py-0.5 hover:bg-[var(--color-brand-light)]/20 disabled:hover:bg-transparent"
                  >
                    <div className={`font-medium truncate flex items-center gap-1.5 ${t.done ? "line-through text-muted-foreground" : ""}`}>
                      <span className="truncate">{t.title}</span>
                      {t.attendee_id && !isIncId(t.attendee_id) && (
                        <span className="text-[9px] uppercase tracking-wide rounded bg-amber-500 text-white px-1 py-0.5 font-bold shrink-0">NI</span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground truncate flex items-center gap-1.5">
                      <CalendarClock className="size-3" />
                      {t.kind.toUpperCase()} · {fmtDate(t.date)} {t.slot ? `· ${fmtSlot(t.slot)}` : ""}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {sharedInbox.length > 0 && (
        <section className="space-y-2 pt-3">
          <div className="flex items-center justify-between">
            <div className="font-display text-lg font-semibold tracking-tight">Shared with you</div>
            <Link href="/shared" className="text-sm text-[var(--color-brand-dark)]">See all</Link>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {sharedInbox.slice(0, 4).map(s => {
              if (!s.attendee) return null;
              const href = isIncId(s.attendee.id)
                ? `/contacts/${encodeURIComponent(s.attendee.id)}`
                : `/bni/${encodeURIComponent(s.attendee.id)}`;
              return (
                <Link key={s.id} href={href} className="rounded-2xl border bg-white p-3 flex items-center gap-3 press hover:border-[var(--color-brand-primary)]">
                  <div className="size-11 rounded-full bg-[var(--color-brand-light)] grid place-items-center font-semibold text-[var(--color-brand-dark)] overflow-hidden">
                    {s.attendee.profile_picture_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={s.attendee.profile_picture_url} alt={s.attendee.name} loading="lazy" className="w-full h-full object-cover" />
                      : initials(s.attendee.name)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{s.attendee.name}</div>
                    <div className="text-xs text-muted-foreground truncate">From {s.from_name} · as {s.kind}</div>
                  </div>
                  <ArrowRight className="size-5 text-[var(--color-brand-primary)]" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-2 pt-4">
        <div className="flex items-center justify-between">
          <div className="font-display text-lg font-semibold tracking-tight flex items-center gap-2">
            <Heart className="size-5 text-[var(--color-brand-primary)] fill-[var(--color-brand-primary)]" />
            Best matches for you
          </div>
          <Link href="/contacts?view=top" className="text-sm text-[var(--color-brand-dark)]">All contacts</Link>
        </div>
        <ShufflingMatches pool={suggested} />
      </section>

      <TaskDialog
        open={!!openTask}
        onOpenChange={(v) => !v && setOpenTask(null)}
        kind={openTask?.kind || "todo"}
        attendee={openTask?.attendee || null}
        defaultTitle={openTask?.title || ""}
        onCreated={(t) => { setTaskList([t, ...taskList]); setOpenTask(null); }}
      />

      <ContactPopup
        open={!!popupId}
        onOpenChange={(v) => !v && setPopupId(null)}
        attendeeId={popupId}
      />
    </AppShell>
  );
}

// Slow single-column rotator: shows N stacked cards, fades one at a time on a
// long interval so the user can actually read each match.
const HOME_MATCH_SLOTS = 3;
const HOME_MATCH_INTERVAL_MS = 7000;
const HOME_MATCH_FADE_MS = 800;

function ShufflingMatches({ pool }: { pool: Attendee[] }) {
  const [shortlistIds, setShortlistIds] = useState<string[]>([]);
  useEffect(() => {
    fetch("/api/shortlist").then(r => r.json()).then(d => setShortlistIds(d.list || [])).catch(() => {});
  }, []);
  const filteredPool = useMemo(
    () => pool.filter(a => !shortlistIds.includes(a.id)),
    [pool, shortlistIds]
  );

  const slotCount = Math.min(HOME_MATCH_SLOTS, filteredPool.length);
  const [visible, setVisible] = useState<Attendee[]>(() => filteredPool.slice(0, slotCount));
  const [fading, setFading] = useState<number | null>(null);

  useEffect(() => { setVisible(filteredPool.slice(0, slotCount)); }, [filteredPool, slotCount]);

  useEffect(() => {
    if (filteredPool.length <= slotCount) return;
    let slotCursor = 0;
    const t = setInterval(() => {
      setVisible(cur => {
        const slot = slotCursor % cur.length;
        slotCursor++;
        const used = new Set(cur.map(a => a.id));
        const candidates = filteredPool.filter(a => !used.has(a.id));
        if (candidates.length === 0) return cur;
        const replacement = candidates[Math.floor(Math.random() * candidates.length)];
        setFading(slot);
        const next = [...cur];
        next[slot] = replacement;
        setTimeout(() => setFading(null), HOME_MATCH_FADE_MS);
        return next;
      });
    }, HOME_MATCH_INTERVAL_MS);
    return () => clearInterval(t);
  }, [filteredPool, slotCount]);

  if (filteredPool.length === 0) {
    return (
      <div className="rounded-2xl border bg-white p-4 text-sm text-muted-foreground">
        Add about-your-business to your profile to see best matches.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-2">
      {visible.map((a, i) => (
        <div
          key={`${a.id}-${i}`}
          className={`transition-all ease-out ${fading === i ? "opacity-40 scale-[0.98]" : "opacity-100 scale-100"}`}
          style={{ transitionDuration: `${HOME_MATCH_FADE_MS}ms` }}
        >
          <AttendeeCardHost a={a} />
        </div>
      ))}
    </div>
  );
}

/**
 * Wires a single Attendee into ContactCard with dialog state.
 * Use anywhere the AI/home/contacts list wants the standard rich card.
 */
export function AttendeeCardHost({ a, rank }: { a: Attendee; rank?: number }) {
  const [shortlisted, setShortlisted] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [waOpen, setWaOpen] = useState(false);

  async function toggleShortlist() {
    try {
      const r = await fetch("/api/shortlist", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendee_id: a.id }),
      });
      if (r.ok) setShortlisted(s => !s);
    } catch {}
  }

  return (
    <>
      <ContactCard
        a={a}
        rank={rank}
        isShortlisted={shortlisted}
        onOpen={() => { /* router push handled inside card */ }}
        onShortlist={toggleShortlist}
        onMeeting={() => setMeetingOpen(true)}
        onShare={() => setShareOpen(true)}
        onWhatsApp={() => setWaOpen(true)}
      />
      <HandshakeDialog open={meetingOpen} onOpenChange={setMeetingOpen} initialContact={a} />
      <ShareDialog open={shareOpen} onOpenChange={setShareOpen} attendee={a} />
      <WhatsAppDialog open={waOpen} onOpenChange={setWaOpen} attendee={a} />
    </>
  );
}

// (#10) AI Agent suggestions panel — sits above Tasks. Caches in sessionStorage 5 min.
type AiSuggestion = { id: string; kind: string; contact_id?: string | null; title: string; body: string; action?: string };

function AiSuggests({ onContactTap }: { onContactTap?: (id: string) => void }) {
  const [list, setList] = useState<AiSuggestion[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [contactsById, setContactsById] = useState<Record<string, { id: string; name: string; profile_picture_url?: string }>>({});

  async function load(force = false) {
    setBusy(true);
    try {
      // Cache in sessionStorage for 5 min so navigation doesn't re-trigger.
      const cacheKey = "ai_sugg_v1";
      if (!force) {
        try {
          const raw = sessionStorage.getItem(cacheKey);
          if (raw) {
            const { ts, list: cached } = JSON.parse(raw);
            if (Date.now() - ts < 5 * 60 * 1000) {
              setList(cached);
              setBusy(false);
              return cached;
            }
          }
        } catch {}
      }
      const r = await fetch("/api/ai/suggest", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerate: force }),
      });
      const d = await r.json();
      const next = d.suggestions || [];
      setList(next);
      try { sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), list: next })); } catch {}
      return next;
    } finally { setBusy(false); }
  }

  useEffect(() => { load(false); }, []);

  // Resolve contact_ids → name + avatar via the lookup endpoint.
  useEffect(() => {
    if (!list) return;
    const ids = list.map(s => s.contact_id).filter((x): x is string => !!x);
    const missing = ids.filter(id => !contactsById[id]);
    if (missing.length === 0) return;
    fetch(`/api/contacts/lookup?ids=${encodeURIComponent(missing.join(","))}`)
      .then(r => r.json()).then(d => {
        const next = { ...contactsById };
        for (const a of d.attendees || []) next[a.id] = a;
        setContactsById(next);
      }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list?.map(s => s.contact_id).join(",")]);

  async function accept(id: string) {
    const r = await fetch("/api/ai/suggest/accept", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    const d = await r.json().catch(() => ({}));
    setList(cur => (cur || []).filter(s => s.id !== id));
    try { sessionStorage.removeItem("ai_sugg_v1"); } catch {}
    // If a comm_draft was generated, jump straight to WhatsApp with the prefilled draft.
    if (d?.wa_link) {
      window.open(d.wa_link, "_blank");
    }
  }
  async function dismiss(id: string) {
    await fetch("/api/ai/suggest/dismiss", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    setList(cur => (cur || []).filter(s => s.id !== id));
    try { sessionStorage.removeItem("ai_sugg_v1"); } catch {}
  }

  if (!list || list.length === 0) {
    if (busy) return null;
    return null;
  }
  const top = list.slice(0, 2);

  return (
    <div className="space-y-2 pt-2">
      <div className="flex items-center justify-between">
        <div className="font-display text-lg font-semibold tracking-tight flex items-center gap-2">
          <Sparkles className="size-5 text-[var(--color-brand-primary)]" /> AI suggestions
        </div>
        <button onClick={() => load(true)} disabled={busy} className="text-sm text-[var(--color-brand-dark)] disabled:opacity-50">
          {busy ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      <div className="rounded-2xl border bg-white divide-y">
        {top.map(s => {
          const a = s.contact_id ? contactsById[s.contact_id] : null;
          const cid = s.contact_id || null;
          return (
            <div key={s.id} className="p-2.5 flex items-start gap-2.5">
              <button
                type="button"
                onClick={() => cid && onContactTap?.(cid)}
                disabled={!cid}
                className="size-9 rounded-full bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-[10px] overflow-hidden shrink-0 press disabled:cursor-default"
                aria-label={a ? `Open ${a.name}` : "AI suggestion"}
              >
                {a?.profile_picture_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={a.profile_picture_url} alt={a.name} loading="lazy" className="w-full h-full object-cover" />
                  : a ? initials(a.name) : <Sparkles className="size-4" />}
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-start gap-1.5">
                  <button
                    type="button"
                    onClick={() => cid && onContactTap?.(cid)}
                    disabled={!cid}
                    className="flex-1 min-w-0 text-left disabled:cursor-default press rounded-md -mx-1 px-1 py-0.5 hover:bg-[var(--color-brand-light)]/20 disabled:hover:bg-transparent"
                  >
                    <div className="font-medium leading-tight truncate text-[13px]">{s.title}</div>
                    <div className="text-[11px] text-muted-foreground line-clamp-2">{s.body}</div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => accept(s.id)}
                      title="Accept"
                      aria-label="Accept"
                      className="size-7 rounded-full bg-[var(--color-brand-primary)] text-white grid place-items-center press hover:bg-[var(--color-brand-alt)]"
                    >
                      <Check className="size-3.5" />
                    </button>
                    <button
                      onClick={() => dismiss(s.id)}
                      title="Dismiss"
                      aria-label="Dismiss"
                      className="size-7 rounded-full bg-white border text-muted-foreground grid place-items-center press hover:bg-[var(--color-brand-light)]/40"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
