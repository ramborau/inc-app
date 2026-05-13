"use client";
import { BottomDrawer, BottomDrawerContent, BottomDrawerHeader, BottomDrawerTitle } from "./ui/bottom-drawer";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { DatePicker } from "./ui/date-picker";
import { CalendarClock, PhoneCall, Users, ListChecks, Sun, Sunset, Moon, ArrowRight, Search, X } from "lucide-react";
import type { Attendee } from "@/lib/data";
import type { Task } from "@/lib/db";
import { useEffect, useState } from "react";
import { cn, initials } from "@/lib/utils";
import { sfx } from "@/lib/sounds";

const MEETING_DAYS = [14, 15, 16, 17, 18];
const MEETING_SLOTS = [
  { id: "9-12", label: "9 AM – 12 PM" },
  { id: "12-3", label: "12 PM – 3 PM" },
  { id: "3-7", label: "3 PM – 7 PM" },
  { id: "7-9", label: "7 PM – 9 PM" },
];
const CB_SLOTS = [
  { id: "morning", label: "Morning", icon: Sun },
  { id: "afternoon", label: "Afternoon", icon: Sunset },
  { id: "evening", label: "Evening", icon: Moon },
];

const KIND_TABS: { id: "callback" | "meeting" | "todo"; label: string; icon: any }[] = [
  { id: "callback", label: "Callback", icon: PhoneCall },
  { id: "meeting", label: "Meeting", icon: Users },
  { id: "todo", label: "Todo", icon: ListChecks },
];

export function TaskDialog({
  open, onOpenChange, kind: initKind, attendee, defaultTitle, onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  kind: "callback" | "meeting" | "todo";
  attendee: Attendee | null;
  defaultTitle?: string;
  onCreated: (t: Task) => void;
}) {
  const [kind, setKind] = useState<typeof initKind>(initKind);
  const [title, setTitle] = useState(defaultTitle || "");
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [day, setDay] = useState<number | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Attendee | null>(attendee);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Attendee[]>([]);

  useEffect(() => {
    if (open) {
      setKind(initKind);
      setPicked(attendee);
      setTitle(defaultTitle || (attendee ? `${initKind === "callback" ? "Call" : initKind === "meeting" ? "Meet" : "Follow up with"} ${attendee.name}` : ""));
      setSlot(null); setDay(null);
      setDate(new Date().toISOString().slice(0, 10));
      setSearchOpen(false); setQ(""); setResults([]);
    }
  }, [open, initKind, attendee, defaultTitle]);

  useEffect(() => {
    if (!searchOpen) return;
    const t = setTimeout(() => {
      fetch(`/api/contacts/search?q=${encodeURIComponent(q)}&limit=12`)
        .then(r => r.json()).then(d => setResults(d.attendees || []))
        .catch(() => setResults([]));
    }, 180);
    return () => clearTimeout(t);
  }, [q, searchOpen]);

  function dateForKind(): string {
    if (kind === "meeting" && day) {
      const t = new Date(); const target = new Date(t.getFullYear(), t.getMonth(), day);
      if (target < new Date(t.getFullYear(), t.getMonth(), t.getDate())) target.setMonth(target.getMonth() + 1);
      return target.toISOString().slice(0, 10);
    }
    return date;
  }

  async function save() {
    if (!title.trim()) return;
    if (kind === "callback" && !slot) return;
    if (kind === "meeting" && (!day || !slot)) return;
    setBusy(true);
    const r = await fetch("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        kind, title,
        date: dateForKind(),
        slot: slot,
        attendee_id: picked?.id || null,
      }),
      headers: { "Content-Type": "application/json" },
    });
    const d = await r.json();
    setBusy(false);
    if (r.ok && d.task) { sfx.ok(); onCreated(d.task); }
  }

  return (
    <BottomDrawer open={open} onOpenChange={onOpenChange}>
      <BottomDrawerContent>
        <BottomDrawerHeader>
          <BottomDrawerTitle>New {kind}</BottomDrawerTitle>
        </BottomDrawerHeader>

        <div className="px-5 pt-3 pb-6 space-y-4">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border bg-white p-1">
            {KIND_TABS.map(t => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setKind(t.id)}
                  className={cn("h-10 rounded-lg flex items-center justify-center gap-1.5 text-sm font-medium press cursor-pointer",
                    kind === t.id ? "bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : "text-muted-foreground")}
                >
                  <Icon className="size-4" /> {t.label}
                </button>
              );
            })}
          </div>

          {/* Contact picker — pre-attached or pickable */}
          {picked ? (
            <div className="rounded-xl border bg-white p-2 flex items-center gap-2.5">
              <div className="size-10 rounded-full bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-xs overflow-hidden shrink-0">
                {picked.profile_picture_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={picked.profile_picture_url} alt={picked.name} loading="lazy" className="w-full h-full object-cover" />
                ) : initials(picked.name)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{picked.name}</div>
                <div className="text-xs text-muted-foreground truncate">{picked.company || picked.profession}</div>
              </div>
              <button
                onClick={() => { setPicked(null); setSearchOpen(true); }}
                className="size-8 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60 cursor-pointer"
                title="Change contact"
                aria-label="Change contact"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setSearchOpen(true)}
              className="control-46 w-full rounded-xl border border-dashed bg-white px-4 flex items-center gap-2 text-sm text-muted-foreground press hover:border-[var(--color-brand-primary)] cursor-pointer"
            >
              <Search className="size-4" /> Attach contact (optional)
            </button>
          )}

          {searchOpen && !picked && (
            <div className="rounded-xl border bg-white p-2 space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input className="pl-10" placeholder="Search name, company, profession..." value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {results.length === 0 && (
                  <div className="text-xs text-muted-foreground p-2 text-center">{q ? "No matches" : "Type to search."}</div>
                )}
                {results.map(a => (
                  <button
                    key={a.id}
                    onClick={() => {
                      setPicked(a);
                      setSearchOpen(false);
                      if (!title.trim()) {
                        setTitle(`${kind === "callback" ? "Call" : kind === "meeting" ? "Meet" : "Follow up with"} ${a.name}`);
                      }
                    }}
                    className="w-full rounded-lg border bg-white p-2 flex items-center gap-2.5 press hover:border-[var(--color-brand-primary)] cursor-pointer"
                  >
                    <div className="size-8 rounded-full bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-[10px] overflow-hidden">
                      {a.profile_picture_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.profile_picture_url} alt={a.name} loading="lazy" className="w-full h-full object-cover" />
                      ) : initials(a.name)}
                    </div>
                    <div className="flex-1 text-left min-w-0">
                      <div className="font-medium truncate text-sm">{a.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{a.company || a.profession}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />

          {kind === "callback" && (
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Date</div>
              <DatePicker value={date} onChange={setDate} fromYear={new Date().getFullYear()} toYear={new Date().getFullYear() + 2} />
              <div className="text-xs uppercase tracking-wider text-muted-foreground pt-2">Time of day</div>
              <div className="grid grid-cols-3 gap-2">
                {CB_SLOTS.map(s => {
                  const Icon = s.icon;
                  return (
                    <button key={s.id} onClick={() => setSlot(s.id)} className={cn("control-46 rounded-xl border bg-white flex items-center justify-center gap-2 press", slot === s.id ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : "")}>
                      <Icon className="size-4" /> {s.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {kind === "meeting" && (
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Day</div>
              <div className="grid grid-cols-5 gap-2">
                {MEETING_DAYS.map(d => (
                  <button key={d} onClick={() => setDay(d)} className={cn("control-46 rounded-xl border bg-white font-display font-semibold press", day === d ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : "")}>
                    {d}
                  </button>
                ))}
              </div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground pt-2">Time slot</div>
              <div className="grid grid-cols-2 gap-2">
                {MEETING_SLOTS.map(s => (
                  <button key={s.id} onClick={() => setSlot(s.id)} className={cn("control-46 rounded-xl border bg-white text-sm press", slot === s.id ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : "")}>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {kind === "todo" && (
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Due date</div>
              <DatePicker value={date} onChange={setDate} fromYear={new Date().getFullYear()} toYear={new Date().getFullYear() + 2} />
            </div>
          )}

          <Button onClick={save} disabled={busy} className="w-full">
            {busy ? "Saving..." : <>Create {kind} <ArrowRight className="size-4" /></>}
          </Button>
        </div>
      </BottomDrawerContent>
    </BottomDrawer>
  );
}
