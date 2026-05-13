"use client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Star, Bookmark, Phone, MessageCircle, Plus, CalendarDays, User, Handshake } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { telLink, whatsappLink } from "@/lib/utils";
import { defaultWAGreeting } from "@/lib/wa";
import { lookupCountry } from "@/lib/countries";
import { TaskDialog } from "@/components/TaskDialog";
import { HandshakeDialog } from "@/components/HandshakeDialog";
import { track } from "@/lib/track";
import { SortFilterBar } from "@/components/SortFilterBar";

const SCANNED_SORT = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "name", label: "Name" },
];

type Card = {
  id: string;
  user_id: string;
  data: any;
  image?: string | null;
  starred: boolean;
  shortlisted: boolean;
  created_at: string;
  scanned_by?: string;
};

export default function ScannedClient({ user, unread, cards: initial, otherCards: initialOthers }:
  { user: any; unread: number; cards: Card[]; otherCards: Card[] }) {
  const [tab, setTab] = useState<"mine" | "all">("mine");
  const [cards, setCards] = useState<Card[]>(initial);
  const [taskFor, setTaskFor] = useState<Card | null>(null);
  const [handshakeFor, setHandshakeFor] = useState<Card | null>(null);
  const [sort, setSort] = useState("newest");

  async function patch(id: string, p: any) {
    await fetch(`/api/scan/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
    setCards(cs => cs.map(c => c.id === id ? { ...c, ...p } : c));
  }

  const list = useMemo(() => {
    const base = tab === "mine" ? cards : initialOthers;
    const arr = [...base];
    const t = (s: string) => new Date(s).getTime();
    switch (sort) {
      case "oldest": arr.sort((a, b) => t(a.created_at) - t(b.created_at)); break;
      case "name": arr.sort((a, b) => (a.data?.name || "").localeCompare(b.data?.name || "")); break;
      default: arr.sort((a, b) => t(b.created_at) - t(a.created_at)); break;
    }
    return arr;
  }, [tab, cards, initialOthers, sort]);

  return (
    <AppShell user={user} unread={unread} title="Scanned">
      <div className="space-y-3 fade-in">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-display text-xl font-semibold tracking-tight leading-tight">Scanned cards</div>
            <div className="text-xs text-muted-foreground">{cards.length} mine · {initialOthers.length} from team</div>
          </div>
          <Button asChild variant="default"><Link href="/scan"><Plus className="size-4" /> Scan new</Link></Button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab("mine")}
            className={`chip pop`}
            data-active={tab === "mine"}
          >
            My scans ({cards.length})
          </button>
          <button
            onClick={() => setTab("all")}
            className={`chip pop`}
            data-active={tab === "all"}
          >
            All scans ({initialOthers.length})
          </button>
        </div>

        <SortFilterBar sortOptions={SCANNED_SORT} value={sort} onChange={setSort} />

        {list.length === 0 && (
          <div className="rounded-2xl border bg-white p-8 text-center text-sm text-muted-foreground">
            {tab === "mine"
              ? <>No scanned cards yet. Tap <Link href="/scan" className="underline text-[var(--color-brand-dark)]">Scan a card</Link> to capture one.</>
              : <>No team scans yet.</>}
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {list.map(c => {
            const phone = (c.data.phones || [])[0] || "";
            const email = (c.data.emails || [])[0] || "";
            const country = lookupCountry(phone);
            const isOthers = tab === "all";
            return (
              <div key={c.id} className="rounded-2xl border bg-white p-3 flex flex-col gap-2">
                {c.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.image} alt="" loading="lazy" decoding="async" className="w-full h-32 object-cover rounded-xl border" />
                )}
                {isOthers && c.scanned_by && (
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1"><User className="size-3" /> Scanned by {c.scanned_by}</div>
                )}
                <div className="font-semibold leading-tight">{c.data.name || "(no name)"}</div>
                <div className="text-sm text-muted-foreground line-clamp-1">{[c.data.role, c.data.company].filter(Boolean).join(" · ")}</div>
                {phone && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={country.flag} className="w-4 h-3 object-cover rounded-sm border" alt="" loading="lazy" />
                    <span className="font-mono">{phone}</span>
                  </div>
                )}
                {email && <div className="text-xs text-muted-foreground truncate">{email}</div>}

                {!isOthers ? (
                  <>
                    <div className="grid grid-cols-4 gap-1 mt-1">
                      <button title="Star" onClick={() => patch(c.id, { starred: !c.starred })} className={`h-9 rounded-lg border bg-white flex items-center justify-center press ${c.starred ? "border-yellow-400 text-yellow-700 bg-yellow-50" : ""}`}>
                        <Star className={`size-4 ${c.starred ? "fill-yellow-400" : ""}`} />
                      </button>
                      <button title="Shortlist" onClick={() => patch(c.id, { shortlisted: !c.shortlisted })} className={`h-9 rounded-lg border bg-white flex items-center justify-center press ${c.shortlisted ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : ""}`}>
                        <Bookmark className={`size-4 ${c.shortlisted ? "fill-current" : ""}`} />
                      </button>
                      <a href={phone ? telLink(phone) : "#"} title="Call" onClick={() => phone && track("call", null, { source: "scan", scan_id: c.id })} className={`h-9 rounded-lg border bg-white flex items-center justify-center press ${!phone ? "opacity-40 pointer-events-none" : ""}`}>
                        <Phone className="size-4" />
                      </a>
                      <a href={phone ? whatsappLink(phone, defaultWAGreeting(c.data, "scan")) : "#"} target="_blank" rel="noreferrer" onClick={() => phone && track("wa", null, { source: "scan", scan_id: c.id })} title="WhatsApp" className={`h-9 rounded-lg border bg-white flex items-center justify-center press ${!phone ? "opacity-40 pointer-events-none" : ""}`}>
                        <MessageCircle className="size-4" />
                      </a>
                    </div>
                    <button onClick={() => setHandshakeFor(c)} className="h-9 mt-1 rounded-lg border bg-[var(--color-brand-dark)] text-white flex items-center justify-center gap-2 press text-sm font-medium">
                      <Handshake className="size-4" /> Handshake
                    </button>
                  </>
                ) : (
                  <div className="grid grid-cols-3 gap-1 mt-1">
                    <a href={phone ? telLink(phone) : "#"} title="Call" onClick={() => phone && track("call", null, { source: "team_scan", scan_id: c.id })} className={`h-9 rounded-lg border bg-white flex items-center justify-center press ${!phone ? "opacity-40 pointer-events-none" : ""}`}>
                      <Phone className="size-4" />
                    </a>
                    <a href={phone ? whatsappLink(phone, defaultWAGreeting(c.data, "scan")) : "#"} target="_blank" rel="noreferrer" onClick={() => phone && track("wa", null, { source: "team_scan", scan_id: c.id })} title="WhatsApp" className={`h-9 rounded-lg border bg-white flex items-center justify-center press ${!phone ? "opacity-40 pointer-events-none" : ""}`}>
                      <MessageCircle className="size-4" />
                    </a>
                    <button title="Create my task" onClick={() => setTaskFor(c)} className="h-9 rounded-lg border bg-white flex items-center justify-center press hover:bg-[var(--color-brand-light)]/60">
                      <CalendarDays className="size-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <TaskDialog
        open={!!taskFor}
        onOpenChange={(v) => !v && setTaskFor(null)}
        kind="callback"
        attendee={taskFor ? ({
          id: `scan:${taskFor.id}`,
          name: taskFor.data.name || "(scanned)",
          company: taskFor.data.company || "",
          profession: taskFor.data.role || "",
        } as any) : null}
        defaultTitle={taskFor ? `Follow up with ${taskFor.data.name || "scan"}` : ""}
        onCreated={() => setTaskFor(null)}
      />

      <HandshakeDialog
        open={!!handshakeFor}
        onOpenChange={(v) => !v && setHandshakeFor(null)}
        scannedCardId={handshakeFor?.id || null}
        initialContact={handshakeFor ? {
          id: `scan:${handshakeFor.id}`,
          name: handshakeFor.data.name || "(scanned)",
          company: handshakeFor.data.company || "",
          profession: handshakeFor.data.role || "",
          phone: (handshakeFor.data.phones || [])[0] || "",
        } : null}
      />
    </AppShell>
  );
}
