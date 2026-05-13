"use client";
import { AppShell } from "@/components/AppShell";
import { UnifiedContactCard, type UnifiedRow } from "@/components/UnifiedContactCard";
import { Users, MousePointerClick, Eye, BadgeCheck, Smartphone, Tablet, Monitor, Globe, Clock, ArrowRight, X, Link2 } from "lucide-react";
import { useMemo, useState } from "react";
import { fmtRelative, fmtDateTime, initials } from "@/lib/utils";
import { parseUA } from "@/lib/userAgent";

export type RawVisit = {
  id: string;
  attendee_id: string;
  source: string;
  referer: string | null;
  user_agent: string | null;
  ip: string | null;
  created_at: string;
};

export type VisitorRow = {
  attendee_id: string;
  visits: RawVisit[];   // sorted newest-first
  row: UnifiedRow;
};

type Tab = "inc" | "bni";

export default function TrackingClient({
  user, unread, rows,
}: {
  user: any;
  unread: number;
  rows: VisitorRow[];
}) {
  const [tab, setTab] = useState<Tab>("inc");
  const [openContact, setOpenContact] = useState<VisitorRow | null>(null);

  const incRows = useMemo(() => rows.filter(v => v.row.source === "inc"), [rows]);
  const bniRows = useMemo(() => rows.filter(v => v.row.source === "bni"), [rows]);
  const totalVisits = useMemo(() => rows.reduce((s, v) => s + (v.visits.length || 0), 0), [rows]);

  const active = tab === "inc" ? incRows : bniRows;

  return (
    <AppShell user={user} unread={unread} title="Link tracking">
      <div className="space-y-3 fade-in">
        {/* Summary stats */}
        <div className="grid grid-cols-3 gap-2">
          <StatTile icon={<Users className="size-4" />} label="Visitors"   value={rows.length} />
          <StatTile icon={<MousePointerClick className="size-4" />} label="Total opens" value={totalVisits} />
          <StatTile icon={<BadgeCheck className="size-4" />} label="INC / BNI" value={`${incRows.length} / ${bniRows.length}`} />
        </div>

        {/* Tabs */}
        <div className="flex w-full rounded-2xl border bg-white overflow-hidden">
          <TabBtn label="INC" count={incRows.length} active={tab === "inc"} onClick={() => setTab("inc")} />
          <TabBtn label="BNI" count={bniRows.length} active={tab === "bni"} onClick={() => setTab("bni")} withDivider />
        </div>

        {active.length === 0 && (
          <div className="rounded-2xl border bg-white p-8 text-center text-sm text-muted-foreground">
            {rows.length === 0 ? (
              <>No one has opened your tracked link yet. Share <span className="font-mono text-foreground">/bookings?id=&lt;attendee_id&gt;</span> and opens show up here.</>
            ) : (
              <>No {tab.toUpperCase()} visitors yet.</>
            )}
          </div>
        )}

        {active.length > 0 && (
          <div className="rounded-2xl border bg-white divide-y">
            {active.map(v => (
              <VisitorListRow key={v.attendee_id} v={v} onOpen={() => setOpenContact(v)} />
            ))}
          </div>
        )}
      </div>

      {openContact && (
        <ContactDrawer v={openContact} onClose={() => setOpenContact(null)} />
      )}
    </AppShell>
  );
}

function VisitorListRow({ v, onOpen }: { v: VisitorRow; onOpen: () => void }) {
  const last = v.visits[0];
  const ua = parseUA(last?.user_agent);
  const DeviceIcon = ua.device === "Tablet" ? Tablet : ua.device === "Desktop" ? Monitor : Smartphone;
  const visits = v.visits.length;
  const r = v.row;
  return (
    <button
      onClick={onOpen}
      className="w-full text-left px-3 py-3 flex items-center gap-3 hover:bg-[var(--color-brand-light)]/20 press transition-colors"
    >
      <div className="size-12 rounded-2xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-[13px] shrink-0 shadow-sm ring-1 ring-[var(--color-brand-primary)]/15 overflow-hidden">
        {r.profile_picture_url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={r.profile_picture_url} alt={r.name} loading="lazy" className="w-full h-full object-cover" />
          : initials(r.name)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold truncate flex items-center gap-1.5">
          <span className="truncate">{r.name}</span>
          {r.is_director && (
            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-amber-500 text-white">DIR</span>
          )}
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {[r.company, r.profession].filter(Boolean).join(" · ") || r.chapter_name || ""}
        </div>
        <div className="text-[11px] text-muted-foreground truncate flex items-center gap-2 mt-1 flex-wrap">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" />
            {last ? fmtRelative(last.created_at) : "no visits"}
          </span>
          <span className="inline-flex items-center gap-1">
            <DeviceIcon className="size-3" />
            {ua.platform} · {ua.browser}
          </span>
          {last?.source && (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] opacity-80">
              <Link2 className="size-3" />
              {last.source}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-col items-end gap-1 shrink-0">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full bg-[var(--color-brand-primary)] text-white shadow-sm">
          <Eye className="size-3" />
          {visits}
        </span>
        <ArrowRight className="size-4 text-muted-foreground" />
      </div>
    </button>
  );
}

function ContactDrawer({ v, onClose }: { v: VisitorRow; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm grid place-items-end sm:place-items-center fade-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl bg-[var(--color-brand-bg)] rounded-t-3xl sm:rounded-3xl drawer-enter overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="px-4 py-3 flex items-center gap-2 border-b bg-white">
          <div className="size-9 rounded-xl grid place-items-center bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] overflow-hidden">
            {v.row.profile_picture_url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={v.row.profile_picture_url} alt={v.row.name} className="w-full h-full object-cover" />
              : initials(v.row.name)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate">{v.row.name}</div>
            <div className="text-[11px] text-muted-foreground truncate">
              {v.visits.length} {v.visits.length === 1 ? "visit" : "visits"} · last {fmtRelative(v.visits[0]?.created_at || "")}
            </div>
          </div>
          <button onClick={onClose} className="size-9 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Full contact card */}
          <UnifiedContactCard row={v.row} />

          {/* Visit history */}
          <div className="rounded-2xl border bg-white overflow-hidden">
            <div className="px-3 py-2 text-[11px] uppercase tracking-wider text-muted-foreground bg-[var(--color-brand-light)]/30 flex items-center gap-2">
              <MousePointerClick className="size-3" /> Visit history · {v.visits.length}
            </div>
            <ul className="divide-y">
              {v.visits.map((visit) => {
                const ua = parseUA(visit.user_agent);
                const DeviceIcon = ua.device === "Tablet" ? Tablet : ua.device === "Desktop" ? Monitor : Smartphone;
                return (
                  <li key={visit.id} className="px-3 py-2.5 flex items-start gap-3 text-xs">
                    <div className={`size-8 rounded-lg grid place-items-center shrink-0 ${ua.device === "Bot" ? "bg-amber-100 text-amber-700" : "bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]"}`}>
                      <DeviceIcon className="size-4" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-foreground text-[13px]">{fmtDateTime(visit.created_at)}</span>
                        <span className="text-muted-foreground">· {fmtRelative(visit.created_at)}</span>
                      </div>
                      <div className="text-muted-foreground flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1">
                          <DeviceIcon className="size-3" /> {ua.device}
                        </span>
                        <span>·</span>
                        <span>{ua.platform}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Globe className="size-3" /> {ua.browser}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {visit.source && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-brand-light)]/40 text-[var(--color-brand-dark)]">{visit.source}</span>
                        )}
                        {visit.referer && (
                          <span className="font-mono text-[10px] text-muted-foreground truncate max-w-[200px]" title={visit.referer}>← {prettyReferer(visit.referer)}</span>
                        )}
                        {visit.ip && (
                          <span className="font-mono text-[10px] text-muted-foreground/80" title={visit.ip}>IP {maskIp(visit.ip)}</span>
                        )}
                      </div>
                      {visit.user_agent && (
                        <details className="text-[10px] text-muted-foreground/80">
                          <summary className="cursor-pointer select-none">Raw user-agent</summary>
                          <div className="font-mono break-all mt-1">{visit.user_agent}</div>
                        </details>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function prettyReferer(ref: string): string {
  try {
    const u = new URL(ref);
    return u.host + (u.pathname === "/" ? "" : u.pathname);
  } catch {
    return ref.length > 40 ? ref.slice(0, 40) + "…" : ref;
  }
}

function maskIp(ip: string): string {
  // Show only the first two octets (or IPv6 prefix) for privacy.
  if (ip.includes(":")) return ip.split(":").slice(0, 2).join(":") + "::***";
  const parts = ip.split(".");
  if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`;
  return "***";
}

function StatTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border bg-white px-3 py-3 flex items-center gap-3">
      <div className="size-9 rounded-xl grid place-items-center bg-[var(--color-brand-light)] text-[var(--color-brand-dark)] shrink-0">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground truncate">{label}</div>
        <div className="text-lg font-display font-semibold leading-none mt-0.5">{value}</div>
      </div>
    </div>
  );
}

function TabBtn({ label, count, active, onClick, withDivider }: {
  label: string; count: number; active: boolean; onClick: () => void; withDivider?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`relative basis-1/2 grow shrink-0 min-w-0 h-12 flex items-center justify-center gap-2 px-2 press transition-colors ${
        withDivider ? "border-l border-[var(--border,rgba(7,94,84,0.12))]" : ""
      } ${
        active
          ? "bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]"
          : "bg-white text-muted-foreground hover:bg-[var(--color-brand-light)]/40"
      }`}
    >
      <span className={`text-sm font-semibold truncate ${active ? "text-[var(--color-brand-dark)]" : ""}`}>{label}</span>
      {count > 0 && (
        <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center leading-none">
          {count > 99 ? "99+" : count}
        </span>
      )}
      {active && (
        <span className="absolute left-0 right-0 bottom-0 h-[3px] bg-[var(--color-brand-primary)]" aria-hidden />
      )}
    </button>
  );
}
