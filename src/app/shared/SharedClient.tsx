"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, Inbox, Send } from "lucide-react";
import type { Attendee } from "@/lib/data";
import { isIncId } from "@/lib/data";
import { initials, fmtDateTime } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { SortFilterBar } from "@/components/SortFilterBar";

const SHARED_SORT = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
];

type Item = {
  id: string; from_user_id: string; to_user_id: string; attendee_id: string;
  kind: "contact" | "client" | "explore"; note?: string | null; created_at: string;
  attendee: Attendee | null;
};

export default function SharedClient({
  user, inbox, sent, usersById, unread,
}: {
  user: { id: string; first_name: string; last_name: string; email: string };
  inbox: Item[]; sent: Item[]; usersById: Record<string, string>; unread: number;
}) {
  const [tab, setTab] = useState<"inbox" | "sent">("inbox");
  const [sort, setSort] = useState("newest");
  const items = useMemo(() => {
    const base = tab === "inbox" ? inbox : sent;
    const arr = [...base];
    const t = (s: string) => new Date(s).getTime();
    if (sort === "oldest") arr.sort((a, b) => t(a.created_at) - t(b.created_at));
    else arr.sort((a, b) => t(b.created_at) - t(a.created_at));
    return arr;
  }, [tab, inbox, sent, sort]);
  return (
    <AppShell user={user} unread={unread} title="Shared">
      <div className="space-y-3 fade-in">
        <div className="grid grid-cols-2 rounded-xl border bg-white p-1 gap-1">
          {(["inbox", "sent"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} className={cn("control-46 rounded-lg flex items-center justify-center gap-2 text-sm font-medium press",
              tab === t ? "bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : "text-muted-foreground")}>
              {t === "inbox" ? <Inbox className="size-4" /> : <Send className="size-4" />}
              {t === "inbox" ? `Inbox (${inbox.length})` : `Sent (${sent.length})`}
            </button>
          ))}
        </div>
        <SortFilterBar sortOptions={SHARED_SORT} value={sort} onChange={setSort} />
        {items.length === 0 && <div className="text-sm text-muted-foreground text-center py-12">Nothing yet.</div>}
        <div className="grid sm:grid-cols-2 gap-2">
          {items.map(it => {
            if (!it.attendee) return null;
            const href = isIncId(it.attendee.id)
              ? `/contacts/${encodeURIComponent(it.attendee.id)}`
              : `/bni/${encodeURIComponent(it.attendee.id)}`;
            return (
              <Link key={it.id} href={href} className="rounded-2xl border bg-white p-3 flex items-center gap-3 press hover:border-[var(--color-brand-primary)]">
                <div className="size-12 rounded-full bg-[var(--color-brand-light)] grid place-items-center font-semibold text-[var(--color-brand-dark)] overflow-hidden">
                  {it.attendee.profile_picture_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={it.attendee.profile_picture_url} alt={it.attendee.name} loading="lazy" className="w-full h-full object-cover" />
                    : initials(it.attendee.name)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <div className="font-medium truncate">{it.attendee.name}</div>
                    <Badge variant="soft">{it.kind}</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {tab === "inbox" ? `From ${usersById[it.from_user_id] || "Someone"}` : `To ${usersById[it.to_user_id] || "Someone"}`} · {fmtDateTime(it.created_at)}
                  </div>
                  {it.note && <div className="text-xs text-muted-foreground truncate">"{it.note}"</div>}
                </div>
                <ArrowRight className="size-4 text-muted-foreground" />
              </Link>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
