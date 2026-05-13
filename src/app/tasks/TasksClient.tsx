"use client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Handshake, Phone, ListChecks, CalendarClock, ArrowRight, Plus, ArrowUpDown, PhoneCall, CalendarDays, MessageCircle, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { initials, fmtDate as fmtDateUtil, fmtRelative, whatsappLink } from "@/lib/utils";
import { TaskDialog } from "@/components/TaskDialog";
import { ContactPopup } from "@/components/ContactPopup";
import { useRouter, useSearchParams } from "next/navigation";
import type { Task } from "@/lib/db";
import { isIncId } from "@/lib/data";
import { SLOTS } from "@/lib/owners";

// Strip leading task verbs ("Call X", "Meet X", "Meeting with X", "Follow up with X")
// so we can derive a contact name from a task title even when attendee_id is null
// (e.g., booking-derived meeting tasks).
function nameFromTitle(t: string): string {
  return (t || "")
    .replace(/^(call|meet|meeting with|follow up with|add reminder for|reminder for|action for)\s+/i, "")
    .trim();
}

// Phone numbers are embedded in the booking-task notes (e.g., "Booked via /bookings · +9198…").
function extractPhone(notes: string | null | undefined): string {
  if (!notes) return "";
  const m = notes.match(/\+?\d[\d\s\-]{7,}/);
  return m ? m[0].trim() : "";
}

function slotLabel(slot: string | null | undefined): string {
  if (!slot) return "";
  return SLOTS.find(s => s.id === slot)?.label || slot;
}

/** Rows created within this window get a green "NEW" pulse pill. */
const RECENT_WINDOW_MS = 24 * 60 * 60 * 1000;
function isRecent(createdAt?: string | null, lastSeen?: number | null): boolean {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  if (Number.isNaN(t)) return false;
  if (lastSeen != null && t > lastSeen) return true;
  return Date.now() - t < RECENT_WINDOW_MS;
}

function NewPill() {
  return (
    <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-[var(--color-brand-primary)] text-white shadow-sm">
      <Sparkles className="size-2.5" /> New
    </span>
  );
}

type Meeting = { id: string; outcome?: string; total_score?: number; kind?: string; tags?: string[]; created_at: string; attendees: { id: string; name: string; profile_picture_url?: string; company?: string }[] };
type Call = { id: string; attendee_id?: string; created_at: string; name: string; company: string; profile_picture_url?: string; source?: string };

type Tab = "meetings" | "calls" | "todos";
type SourceFilter = "all" | "inc" | "ni";
type MeetingsPhase = "passed" | "planned";

const fmtDate = fmtDateUtil;
const fmtRel = fmtRelative;

export function NIBadge() {
  return (
    <span className="text-[9px] uppercase tracking-wide rounded bg-amber-500 text-white px-1 py-0.5 font-bold">
      NI
    </span>
  );
}

/** Returns true when this task/row is non-INC: has an attendee_id but it's not in ATTENDEES. */
function isNonInc(attendee_id: string | null | undefined): boolean {
  return !!attendee_id && !isIncId(attendee_id);
}

const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "date_asc", label: "By date asc" },
  { value: "date_desc", label: "By date desc" },
  { value: "kind", label: "By kind" },
];

export default function TasksClient({
  user, unread, tasks: initialTasks, meetings, calls,
  avatarById = {}, avatarByPhone = {}, nameById = {}, nameByPhone = {},
}: {
  user: any; unread: number; tasks: Task[]; meetings: Meeting[]; calls: Call[];
  avatarById?: Record<string, string>;
  avatarByPhone?: Record<string, string>;
  nameById?: Record<string, string>;
  nameByPhone?: Record<string, string>;
}) {
  const sp = useSearchParams();
  const router = useRouter();
  const initialTab = (sp?.get("tab") as Tab) || "todos";
  // Source defaults to "all" so every freshly-opened tab shows the full list.
  // Only honour an explicit ?source= override.
  const initialSource = (sp?.get("source") as SourceFilter) || "all";
  const [tab, setTab] = useState<Tab>(["meetings","calls","todos"].includes(initialTab) ? initialTab : "todos");
  const [source, setSource] = useState<SourceFilter>(["all","inc","ni"].includes(initialSource) ? initialSource : "all");
  const [sort, setSort] = useState<string>("newest");
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [openNew, setOpenNew] = useState(false);
  const [newKind, setNewKind] = useState<"todo" | "meeting" | "callback">("todo");
  const [popupId, setPopupId] = useState<string | null>(null);
  const [meetingsPhase, setMeetingsPhase] = useState<MeetingsPhase>("planned");

  // Persist "last seen" timestamp so we can highlight new arrivals between visits.
  // Stamp once on mount with the previous value, then rewrite to now() when the
  // user actually leaves so the indicator persists across tab switches.
  const [lastSeenAt, setLastSeenAt] = useState<number | null>(null);
  useEffect(() => {
    try {
      const prev = Number(localStorage.getItem("tasks:lastSeenAt") || "0") || null;
      setLastSeenAt(prev);
      // After 3 seconds (user has had time to see what's new), stamp now.
      const t = setTimeout(() => {
        try { localStorage.setItem("tasks:lastSeenAt", String(Date.now())); } catch {}
      }, 3000);
      return () => clearTimeout(t);
    } catch {}
  }, []);

  // Today (local) ISO yyyy-mm-dd, used to split meetings/bookings into Passed vs Planned.
  const todayIso = new Date().toISOString().slice(0, 10);

  // Persist source-filter to URL.
  useEffect(() => {
    const params = new URLSearchParams(sp?.toString() || "");
    if (source === "all") params.delete("source"); else params.set("source", source);
    if (tab !== "todos") params.set("tab", tab); else params.delete("tab");
    const next = params.toString();
    router.replace(next ? `/tasks?${next}` : "/tasks", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, tab]);

  function matchSource(attendee_id: string | null | undefined): boolean {
    if (source === "all") return true;
    if (source === "inc") {
      // INC source means: no attendee or INC attendee.
      return !attendee_id || isIncId(attendee_id);
    }
    return isNonInc(attendee_id);
  }

  // Todos = everything except callback (which now lives under the Calls tab)
  // and except booking-derived meetings (which live under Meetings).
  const todosBase = useMemo(() => tasks.filter(t => t.kind === "todo" || t.kind === "action"), [tasks]);

  const todos = useMemo(() => {
    const filtered = todosBase.filter(t => matchSource(t.attendee_id));
    return sortTasks(filtered, sort);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todosBase, source, sort]);

  // Callback tasks belong in the Calls tab so the user has one place for everything phone-related.
  const callbackTasks = useMemo(() => tasks.filter(t => t.kind === "callback"), [tasks]);

  const meetingsFiltered = useMemo(() => {
    return meetings.filter(m => {
      if (source === "all") return true;
      const ids = m.attendees.map(a => a.id);
      if (source === "inc") return ids.length === 0 || ids.some(id => isIncId(id));
      // NI: at least one non-INC attendee
      return ids.some(id => !isIncId(id));
    });
  }, [meetings, source]);

  // Booking-derived meetings live in `tasks` (kind=meeting, attendee_id=null).
  // Surface them in the Meetings tab as virtual rows so the owner sees their
  // booked guests alongside handshake meetings.
  const bookingMeetings = useMemo(() => {
    return tasks
      .filter(t => t.kind === "meeting" && !t.attendee_id)
      .map(t => ({
        id: t.id,
        guest_name: nameFromTitle(t.title) || t.title,
        phone: extractPhone(t.notes),
        date: t.date,
        slot: t.slot || null,
        slot_label: slotLabel(t.slot),
        created_at: t.created_at,
      }));
  }, [tasks]);

  const callsFiltered = useMemo(() => {
    return calls.filter(c => matchSource(c.attendee_id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calls, source]);

  const counts = {
    meetings: meetingsFiltered.length + bookingMeetings.length,
    calls: callsFiltered.length + callbackTasks.filter(t => !t.done).length,
    todos: todos.filter(t => !t.done).length,
  };

  // Count rows created since the user's last visit, per tab. Shows as a small
  // green NEW badge on the tab header so the user knows where to look first.
  const newCounts = useMemo(() => ({
    meetings: meetingsFiltered.filter(m => isRecent(m.created_at, lastSeenAt)).length
            + bookingMeetings.filter(b => isRecent(b.created_at, lastSeenAt)).length,
    calls: callsFiltered.filter(c => isRecent(c.created_at, lastSeenAt)).length
         + callbackTasks.filter(t => !t.done && isRecent(t.created_at, lastSeenAt)).length,
    todos: todos.filter(t => !t.done && isRecent(t.created_at, lastSeenAt)).length,
  }), [meetingsFiltered, bookingMeetings, callsFiltered, callbackTasks, todos, lastSeenAt]);

  async function toggleDone(id: string, done: boolean) {
    setTasks(tasks.map(t => t.id === id ? { ...t, done: !done } : t));
    fetch(`/api/tasks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ done: !done }) }).catch(() => {});
  }

  return (
    <AppShell user={user} unread={unread} title="Tasks">
      <div className="space-y-3 fade-in">
        {/* Segmented tabs — equal 1/3 width, shared borders, no gap, icon + label inline, red count badge */}
        <div className="flex w-full rounded-2xl border bg-white overflow-hidden">
          <TabBtn label="Meetings" icon={<Handshake className="size-4" />} count={counts.meetings} newCount={newCounts.meetings} active={tab === "meetings"} onClick={() => setTab("meetings")} />
          <TabBtn label="Calls"    icon={<Phone className="size-4" />}     count={counts.calls}    newCount={newCounts.calls}    active={tab === "calls"}    onClick={() => setTab("calls")} withDivider />
          <TabBtn label="Todos"    icon={<ListChecks className="size-4" />} count={counts.todos}   newCount={newCounts.todos}   active={tab === "todos"}    onClick={() => setTab("todos")} withDivider />
        </div>

        {/* Source filter pills + Sort + New (kind matches active tab) */}
        <div className="flex items-center gap-2 flex-wrap min-h-[46px]">
          {(["all","inc","ni"] as const).map(s => (
            <button
              key={s}
              onClick={() => setSource(s)}
              className="chip pop press text-xs min-h-[46px] px-3"
              data-active={source === s ? "true" : undefined}
            >
              {s === "all" ? "All" : s === "inc" ? "INC only" : "NI only"}
            </button>
          ))}
          <div className="ml-auto flex items-center gap-1.5 min-h-[46px]">
            <ArrowUpDown className="size-3.5 text-muted-foreground" />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="min-h-[46px] rounded-lg border bg-white px-2 text-xs focus-ring"
            >
              {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <Button
              onClick={() => {
                const k = tab === "meetings" ? "meeting" : tab === "calls" ? "callback" : "todo";
                setNewKind(k);
                setOpenNew(true);
              }}
              title={`New ${tab === "meetings" ? "meeting" : tab === "calls" ? "call" : "task"}`}
              aria-label="Create new"
              className="min-h-[46px] min-w-[46px] p-0 rounded-md cursor-pointer"
            >
              <Plus className="size-5" />
            </Button>
          </div>
        </div>

        {tab === "todos" && (
          <>
            {todos.length === 0 && (
              <div className="rounded-2xl border bg-white p-8 text-center text-sm text-muted-foreground">No todos yet. Tap New to add one, or save one from a meeting.</div>
            )}
            <div className="rounded-2xl border bg-white divide-y">
              {todos.map(t => (
                <TodoRow
                  key={t.id}
                  t={t}
                  fresh={isRecent(t.created_at, lastSeenAt)}
                  onToggle={() => toggleDone(t.id, t.done)}
                  onOpen={(aid) => setPopupId(aid)}
                  avatarById={avatarById}
                  avatarByPhone={avatarByPhone}
                  nameById={nameById}
                  nameByPhone={nameByPhone}
                />
              ))}
            </div>
          </>
        )}

        {tab === "meetings" && (
          <>
            {/* Passed / Planned sub-tabs */}
            <div className="grid grid-cols-2 gap-1 rounded-xl border bg-white p-1">
              {(["passed", "planned"] as const).map(p => {
                const counts = {
                  passed: meetingsFiltered.length + bookingMeetings.filter(b => !b.date || b.date < todayIso).length,
                  planned: bookingMeetings.filter(b => b.date && b.date >= todayIso).length,
                };
                const active = meetingsPhase === p;
                return (
                  <button
                    key={p}
                    onClick={() => setMeetingsPhase(p)}
                    className={`flex-1 h-10 rounded-lg flex items-center justify-center gap-1.5 text-sm font-medium press transition-colors ${
                      active
                        ? "bg-[var(--color-brand-primary)] text-white shadow"
                        : "text-muted-foreground hover:bg-[var(--color-brand-light)]/40"
                    }`}
                  >
                    {p === "passed" ? "Passed" : "Planned"}
                    <span className={`text-[10px] font-bold ${active ? "opacity-90" : "opacity-70"}`}>· {counts[p]}</span>
                  </button>
                );
              })}
            </div>

            {/* Planned: booked-in-future meetings */}
            {meetingsPhase === "planned" && (() => {
              const planned = bookingMeetings.filter(b => b.date && b.date >= todayIso)
                .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
              if (planned.length === 0) {
                return <div className="rounded-2xl border bg-white p-8 text-center text-sm text-muted-foreground">No planned meetings. Bookings made via /bookings or new meetings you schedule show up here.</div>;
              }
              return (
                <div className="rounded-2xl border bg-white divide-y">
                  <div className="px-3 py-2 text-[11px] uppercase tracking-wider text-muted-foreground bg-[var(--color-brand-light)]/30">
                    Upcoming ({planned.length})
                  </div>
                  {planned.map(b => (
                    <BookingRow key={b.id} b={b} fresh={isRecent(b.created_at, lastSeenAt)} avatarByPhone={avatarByPhone} nameByPhone={nameByPhone} />
                  ))}
                </div>
              );
            })()}

            {/* Passed: completed handshakes + bookings whose date has gone */}
            {meetingsPhase === "passed" && meetingsFiltered.length === 0 && bookingMeetings.filter(b => !b.date || b.date < todayIso).length === 0 && (
              <div className="rounded-2xl border bg-white p-8 text-center text-sm text-muted-foreground">No past meetings yet. Tap the Meeting button (bottom nav) or + to log one.</div>
            )}

            {meetingsPhase === "passed" && bookingMeetings.filter(b => !b.date || b.date < todayIso).length > 0 && (
              <div className="rounded-2xl border bg-white divide-y mb-3">
                <div className="px-3 py-2 text-[11px] uppercase tracking-wider text-muted-foreground bg-[var(--color-brand-light)]/30">
                  Booked via /bookings ({bookingMeetings.filter(b => !b.date || b.date < todayIso).length})
                </div>
                {bookingMeetings.filter(b => !b.date || b.date < todayIso).map(b => (
                  <BookingRow key={b.id} b={b} fresh={isRecent(b.created_at, lastSeenAt)} avatarByPhone={avatarByPhone} nameByPhone={nameByPhone} />
                ))}
              </div>
            )}

            {meetingsPhase === "passed" && meetingsFiltered.length > 0 && (
            <div className="rounded-2xl border bg-white divide-y">
              {meetingsFiltered.map(m => {
                const hasNi = m.attendees.some(a => !isIncId(a.id));
                const firstId = m.attendees[0]?.id || null;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => firstId && setPopupId(firstId)}
                    disabled={!firstId}
                    className="w-full text-left px-3 py-2.5 flex items-center gap-3 press hover:bg-[var(--color-brand-light)]/20 disabled:hover:bg-transparent"
                  >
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
                      <div className="font-medium truncate flex items-center gap-1.5">
                        <span className="truncate">{m.attendees.map(a => a.name.split(" ")[0]).slice(0, 3).join(", ")}</span>
                        {hasNi && <NIBadge />}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {(m.outcome || "").toUpperCase() || "LOGGED"} · {(m.kind || "").toUpperCase()} · {fmtRel(m.created_at)}
                      </div>
                    </div>
                    {typeof m.total_score === "number" && m.total_score > 0 && (
                      <span className="text-[11px] uppercase font-bold px-2 py-0.5 rounded-md bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]">
                        {m.total_score >= 11 ? `${m.total_score}/25` : `${m.total_score}/10`}
                      </span>
                    )}
                    <ArrowRight className="size-4 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
            )}
          </>
        )}

        {tab === "calls" && (
          <>
            {callsFiltered.length === 0 && callbackTasks.length === 0 && (
              <div className="rounded-2xl border bg-white p-8 text-center text-sm text-muted-foreground">
                No calls or callbacks yet. Calls placed from contact cards or scans, plus any "Follow-up call" tasks, will show up here.
              </div>
            )}
            {/* Callback tasks first (these are PLANNED calls — actionable). */}
            {callbackTasks.length > 0 && (
              <div className="rounded-2xl border bg-white divide-y mb-3">
                <div className="px-3 py-2 text-[11px] uppercase tracking-wider text-muted-foreground bg-[var(--color-brand-light)]/30">
                  Planned callbacks ({callbackTasks.filter(t => !t.done).length})
                </div>
                {callbackTasks.map(t => (
                  <TodoRow
                    key={t.id}
                    t={t}
                    fresh={isRecent(t.created_at, lastSeenAt)}
                    onToggle={() => toggleDone(t.id, t.done)}
                    onOpen={(aid) => setPopupId(aid)}
                    avatarById={avatarById}
                    avatarByPhone={avatarByPhone}
                    nameById={nameById}
                    nameByPhone={nameByPhone}
                  />
                ))}
              </div>
            )}
            {/* Past calls from the events log (calls actually placed). */}
            {callsFiltered.length > 0 && (
              <div className="rounded-2xl border bg-white divide-y">
                <div className="px-3 py-2 text-[11px] uppercase tracking-wider text-muted-foreground bg-[var(--color-brand-light)]/30">
                  Recent calls ({callsFiltered.length})
                </div>
                {callsFiltered.map(c => (
                  <div key={c.id} className="px-3 py-3 flex items-center gap-3 hover:bg-[var(--color-brand-light)]/15 transition-colors">
                    <div className="size-12 rounded-2xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-[13px] shrink-0 shadow-sm ring-1 ring-[var(--color-brand-primary)]/15 overflow-hidden">
                      {c.profile_picture_url
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={c.profile_picture_url} alt={c.name} loading="lazy" className="w-full h-full object-cover" />
                        : initials(c.name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate flex items-center gap-1.5">
                        <span className="truncate">{c.name}</span>
                        {isNonInc(c.attendee_id) && <NIBadge />}
                      </div>
                      <div className="text-xs text-muted-foreground truncate flex items-center gap-1.5 mt-0.5">
                        <Phone className="size-3" /> {fmtRel(c.created_at)}{c.source ? ` · ${c.source}` : ""}
                      </div>
                    </div>
                    {c.attendee_id && isIncId(c.attendee_id) && (
                      <Link href={`/contacts/${encodeURIComponent(c.attendee_id)}`} className="size-9 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60"><ArrowRight className="size-4" /></Link>
                    )}
                    {c.attendee_id && !isIncId(c.attendee_id) && (
                      <Link href={`/bni/${encodeURIComponent(c.attendee_id)}`} className="size-9 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60"><ArrowRight className="size-4" /></Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <TaskDialog
        open={openNew}
        onOpenChange={(v) => { setOpenNew(v); if (!v) setNewKind("todo"); }}
        kind={newKind}
        attendee={null}
        onCreated={(t) => { setTasks([t, ...tasks]); setOpenNew(false); setNewKind("todo"); }}
      />

      <ContactPopup
        open={!!popupId}
        onOpenChange={(v) => !v && setPopupId(null)}
        attendeeId={popupId}
      />
    </AppShell>
  );
}

function sortTasks(arr: Task[], sort: string): Task[] {
  const out = [...arr];
  const t = (s?: string | null) => s ? new Date(s).getTime() : 0;
  switch (sort) {
    case "oldest": out.sort((a, b) => t(a.created_at) - t(b.created_at)); break;
    case "date_asc": out.sort((a, b) => t(a.date) - t(b.date)); break;
    case "date_desc": out.sort((a, b) => t(b.date) - t(a.date)); break;
    case "kind": out.sort((a, b) => (a.kind || "").localeCompare(b.kind || "")); break;
    default: out.sort((a, b) => t(b.created_at) - t(a.created_at)); break;
  }
  return out;
}

/** Card-style row for a booking-derived meeting (no INC/BNI contact id). */
function BookingRow({ b, fresh, avatarByPhone = {}, nameByPhone = {} }: {
  b: { id: string; guest_name: string; phone: string; date: string; slot_label: string; created_at: string };
  fresh: boolean;
  avatarByPhone?: Record<string, string>;
  nameByPhone?: Record<string, string>;
}) {
  const waMsg = `Hi ${b.guest_name.split(" ")[0] || ""}, looking forward to our meeting${b.date ? ` on ${fmtDateUtil(b.date)}` : ""}${b.slot_label ? ` (${b.slot_label})` : ""}.`;
  const digits = (b.phone || "").replace(/\D/g, "");
  const avatar = digits ? avatarByPhone[digits] : undefined;
  const realName = digits ? nameByPhone[digits] : undefined;
  const displayName = realName || b.guest_name;
  return (
    <div className="px-3 py-3 flex items-center gap-3 hover:bg-[var(--color-brand-light)]/15 transition-colors">
      <div className="size-12 rounded-2xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-[13px] shrink-0 shadow-sm ring-1 ring-[var(--color-brand-primary)]/15 overflow-hidden">
        {avatar
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={avatar} alt={displayName} loading="lazy" className="w-full h-full object-cover" />
          : initials(displayName)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold truncate flex items-center gap-1.5">
          <span className="truncate">{displayName}</span>
          {fresh && <NewPill />}
        </div>
        <div className="text-xs text-muted-foreground truncate flex items-center gap-1.5 mt-0.5">
          <CalendarDays className="size-3" />
          <span>{fmtDateUtil(b.date)}</span>
          {b.slot_label && <><span>·</span><span>{b.slot_label}</span></>}
        </div>
        {b.phone && (
          <div className="text-[11px] text-muted-foreground font-mono mt-0.5 truncate">{b.phone}</div>
        )}
      </div>
      {b.phone && (
        <div className="flex items-center gap-1 shrink-0">
          <a
            href={whatsappLink(b.phone, waMsg)}
            target="_blank"
            rel="noreferrer"
            className="size-10 rounded-xl grid place-items-center bg-[var(--color-brand-primary)] text-white press shadow-sm hover:brightness-105"
            title="WhatsApp"
            aria-label="WhatsApp"
          >
            <MessageCircle className="size-4" />
          </a>
          <a
            href={`tel:${b.phone}`}
            className="size-10 rounded-xl grid place-items-center border bg-white text-[var(--color-brand-dark)] press hover:bg-[var(--color-brand-light)]/60"
            title="Call"
            aria-label="Call"
          >
            <Phone className="size-4" />
          </a>
        </div>
      )}
    </div>
  );
}

/** Card-style row for a Todos/Callback/Meeting task. */
function TodoRow({
  t, fresh, onToggle, onOpen,
  avatarById = {}, avatarByPhone = {}, nameById = {}, nameByPhone = {},
}: {
  t: Task;
  fresh: boolean;
  onToggle: () => void;
  onOpen: (attendeeId: string) => void;
  avatarById?: Record<string, string>;
  avatarByPhone?: Record<string, string>;
  nameById?: Record<string, string>;
  nameByPhone?: Record<string, string>;
}) {
  const aid = t.attendee_id || null;
  const phone = extractPhone(t.notes);
  const phoneDigits = phone.replace(/\D/g, "");
  // Prefer id-based avatar (deterministic, links to a real profile), fall back
  // to phone-match (booking-derived rows), then to initials.
  const avatar = (aid && avatarById[aid]) || (phoneDigits && avatarByPhone[phoneDigits]) || "";
  const realName = (aid && nameById[aid]) || (phoneDigits && nameByPhone[phoneDigits]) || "";
  const contactName = realName || nameFromTitle(t.title);
  const slot = slotLabel(t.slot);
  const KindIcon = t.kind === "callback" ? PhoneCall
    : t.kind === "meeting" ? CalendarDays
    : ListChecks;
  const waMsg = `Hi ${contactName.split(" ")[0] || "there"},`;
  return (
    <div className="px-3 py-3 flex items-center gap-3 hover:bg-[var(--color-brand-light)]/15 transition-colors">
      <button
        onClick={onToggle}
        className={`size-6 rounded-md grid place-items-center border shrink-0 press ${
          t.done
            ? "bg-[var(--color-brand-primary)] border-[var(--color-brand-primary)]"
            : "bg-white"
        }`}
        aria-label="Toggle done"
      >
        {t.done && <span className="text-white text-xs">✓</span>}
      </button>
      <div className="size-12 rounded-2xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-[13px] shrink-0 shadow-sm ring-1 ring-[var(--color-brand-primary)]/15 overflow-hidden">
        {avatar
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={avatar} alt={contactName || t.title} loading="lazy" className="w-full h-full object-cover" />
          : initials(contactName || t.title)}
      </div>
      <button
        type="button"
        onClick={() => aid && onOpen(aid)}
        disabled={!aid}
        className="flex-1 min-w-0 text-left disabled:cursor-default press rounded-md -mx-1 px-1 py-0.5 hover:bg-[var(--color-brand-light)]/20 disabled:hover:bg-transparent"
      >
        <div className={`font-semibold truncate flex items-center gap-1.5 ${t.done ? "line-through text-muted-foreground" : ""}`}>
          <span className="truncate">{t.title}</span>
          {isNonInc(t.attendee_id) && <NIBadge />}
          {fresh && !t.done && <NewPill />}
        </div>
        <div className="text-xs text-muted-foreground truncate flex items-center gap-1.5 mt-0.5">
          <KindIcon className="size-3" />
          <span className="uppercase">{t.kind}</span>
          <span>·</span>
          <span>{fmtDateUtil(t.date)}</span>
          {slot && <><span>·</span><span>{slot}</span></>}
        </div>
        {phone && (
          <div className="text-[11px] text-muted-foreground font-mono mt-0.5 truncate">{phone}</div>
        )}
      </button>
      {phone && !t.done && (
        <div className="flex items-center gap-1 shrink-0">
          <a
            href={whatsappLink(phone, waMsg)}
            target="_blank"
            rel="noreferrer"
            className="size-10 rounded-xl grid place-items-center bg-[var(--color-brand-primary)] text-white press shadow-sm hover:brightness-105"
            title="WhatsApp"
            aria-label="WhatsApp"
          >
            <MessageCircle className="size-4" />
          </a>
          <a
            href={`tel:${phone}`}
            className="size-10 rounded-xl grid place-items-center border bg-white text-[var(--color-brand-dark)] press hover:bg-[var(--color-brand-light)]/60"
            title="Call"
            aria-label="Call"
          >
            <Phone className="size-4" />
          </a>
        </div>
      )}
    </div>
  );
}

function TabBtn({
  label, icon, count, newCount = 0, active, onClick, withDivider,
}: {
  label: string;
  icon: React.ReactNode;
  count: number;
  newCount?: number;
  active: boolean;
  onClick: () => void;
  withDivider?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`relative basis-1/3 grow shrink-0 min-w-0 h-12 flex items-center justify-center gap-2 px-2 press transition-colors ${
        withDivider ? "border-l border-[var(--border,rgba(7,94,84,0.12))]" : ""
      } ${
        active
          ? "bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]"
          : "bg-white text-muted-foreground hover:bg-[var(--color-brand-light)]/40"
      }`}
    >
      <span className={`shrink-0 grid place-items-center ${active ? "text-[var(--color-brand-dark)]" : ""}`}>{icon}</span>
      <span className={`text-sm font-semibold truncate ${active ? "text-[var(--color-brand-dark)]" : ""}`}>{label}</span>
      {count > 0 && (
        <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center leading-none">
          {count > 99 ? "99+" : count}
        </span>
      )}
      {newCount > 0 && (
        <span className="absolute top-1 right-1 inline-flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider px-1 py-0.5 rounded-full bg-[var(--color-brand-primary)] text-white shadow animate-pulse">
          +{newCount}
        </span>
      )}
      {active && (
        <span className="absolute left-0 right-0 bottom-0 h-[3px] bg-[var(--color-brand-primary)]" aria-hidden />
      )}
    </button>
  );
}
