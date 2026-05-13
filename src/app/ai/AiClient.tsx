"use client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Send, Plus, Trash2, MessagesSquare, ArrowRight, Bookmark, Share2, ExternalLink, BookmarkCheck, ListPlus, Phone, MessageCircle, Copy, CheckCheck, Handshake } from "lucide-react";
import { AttendeeCardHost } from "@/app/HomeClient";
import { telLink, whatsappLink, fmtDateTime } from "@/lib/utils";
import { track } from "@/lib/track";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Attendee } from "@/lib/data";
import { TaskDialog } from "@/components/TaskDialog";
import { ShareDialog } from "@/components/ShareDialog";
import { sfx } from "@/lib/sounds";
import { getUserProfile } from "@/lib/userProfiles";

type MatchedMeta = Record<string, { role?: "CUSTOMER" | "SOURCE" | "BOTH" | string; why?: string; opener?: string }>;
type Msg = { role: "user" | "assistant" | "system"; content: string; ts?: number; matched_contact_ids?: string[]; matched_meta?: MatchedMeta };
type Thread = { id: string; title: string; messages: Msg[]; created_at: string };

export default function AiClient({ user, unread, suggested, threads: initialThreads }:
  { user: { id: string; first_name: string; last_name: string; email: string }; unread: number; suggested: Attendee[]; threads: Thread[] }) {
  const [threads, setThreads] = useState<Thread[]>(initialThreads);
  const [active, setActive] = useState<string | null>(initialThreads[0]?.id || null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const cur = threads.find(t => t.id === active) || null;

  const [contactsById, setContactsById] = useState<Record<string, Attendee>>(() =>
    Object.fromEntries(suggested.map(a => [a.id, a]))
  );
  const [shortlist, setShortlist] = useState<string[]>([]);
  useEffect(() => { fetch("/api/shortlist").then(r => r.json()).then(d => setShortlist(d.list || [])); }, []);

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [cur?.messages.length, busy]);

  const allMatchedIds = useMemo(() => {
    const s = new Set<string>();
    cur?.messages.forEach(m => (m.matched_contact_ids || []).forEach(id => s.add(id)));
    return [...s];
  }, [cur]);

  useEffect(() => {
    const missing = allMatchedIds.filter(id => !contactsById[id]);
    if (missing.length === 0) return;
    fetch(`/api/contacts/lookup?ids=${encodeURIComponent(missing.join(","))}`)
      .then(r => r.json()).then(d => {
        const next = { ...contactsById };
        for (const a of d.attendees || []) next[a.id] = a;
        setContactsById(next);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allMatchedIds.join(",")]);

  async function newThread(prefill?: string) {
    const r = await fetch("/api/ai/threads", { method: "POST", body: JSON.stringify({ title: (prefill || "New chat").slice(0, 60) }), headers: { "Content-Type": "application/json" } });
    const d = await r.json();
    setThreads([d.thread, ...threads]);
    setActive(d.thread.id);
    if (prefill) setTimeout(() => send(prefill, d.thread.id), 50);
  }

  async function send(text?: string, threadId?: string | null) {
    const msg = (text ?? input).trim(); if (!msg || busy) return;
    let tid = threadId ?? active;
    if (!tid) {
      const r = await fetch("/api/ai/threads", { method: "POST", body: JSON.stringify({ title: msg.slice(0, 60) }), headers: { "Content-Type": "application/json" } });
      const d = await r.json(); tid = d.thread.id;
      setThreads(t => [d.thread, ...t]); setActive(tid);
    }
    setInput(""); setBusy(true);
    setThreads(ts => ts.map(t => t.id === tid ? { ...t, messages: [...t.messages, { role: "user", content: msg, ts: Date.now() }] } : t));
    try {
      const r = await fetch("/api/ai/chat", { method: "POST", body: JSON.stringify({ threadId: tid, message: msg }), headers: { "Content-Type": "application/json" } });
      const d = await r.json();
      if (d.thread) {
        setThreads(ts => ts.map(t => t.id === tid ? d.thread : t));
        if (d.matched?.length) {
          const next = { ...contactsById };
          for (const a of d.matched) next[a.id] = a;
          setContactsById(next);
        }
      }
    } finally { setBusy(false); }
  }

  async function delThread(id: string) {
    await fetch(`/api/ai/threads/${id}`, { method: "DELETE" });
    setThreads(ts => ts.filter(t => t.id !== id));
    if (active === id) setActive(null);
  }

  async function bulkShortlist(ids: string[]) {
    sfx.ok();
    for (const id of ids) {
      if (!shortlist.includes(id)) {
        await fetch("/api/shortlist", { method: "POST", body: JSON.stringify({ attendee_id: id }), headers: { "Content-Type": "application/json" } });
      }
    }
    const r = await fetch("/api/shortlist").then(r => r.json());
    setShortlist(r.list || shortlist);
  }

  async function toggleShortOne(id: string) {
    const r = await fetch("/api/shortlist", { method: "POST", body: JSON.stringify({ attendee_id: id }), headers: { "Content-Type": "application/json" } });
    const d = await r.json(); setShortlist(d.list || shortlist);
    sfx.tap();
  }

  const [taskFor, setTaskFor] = useState<Attendee | null>(null);
  const [shareFor, setShareFor] = useState<Attendee | null>(null);

  const promptPool = useMemo(() => getUserProfile(user.id).promptChips, [user.id]);

  return (
    <AppShell user={user} unread={unread} title="Ask AI">
      <div className="space-y-3 fade-in">
        {!cur && (
          <>
            <section>
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1">Try one</div>
              <RotatingChips pool={promptPool} onPick={(s) => newThread(s)} />
            </section>

            <section>
              <div className="flex items-center justify-between mb-1">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Suggested for you</div>
                <Link href="/contacts" className="text-xs text-[var(--color-brand-dark)]">All →</Link>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {suggested.slice(0, 9).map(a => (
                  <AttendeeCardHost key={a.id} a={a} />
                ))}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between mb-1">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Past threads</div>
                <Button variant="dark" size="sm" onClick={() => newThread()}><Plus className="size-4" /> New chat</Button>
              </div>
              <div className="space-y-2">
                {threads.length === 0 && <div className="text-sm text-muted-foreground">No threads yet.</div>}
                {threads.map(t => (
                  <button key={t.id} onClick={() => setActive(t.id)} className="w-full text-left rounded-xl border bg-white p-3 press flex items-center gap-2 hover:border-[var(--color-brand-primary)]">
                    <MessagesSquare className="size-4 text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{t.title || "Untitled"}</div>
                      <div className="text-xs text-muted-foreground">{fmtDateTime(t.created_at)}</div>
                    </div>
                    <ArrowRight className="size-4 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {cur && (
          <div className="grid grid-rows-[auto_1fr_auto] gap-2 min-h-[60vh]">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <Button variant="dark" size="sm" onClick={() => newThread()}><Plus className="size-4" /> New</Button>
              {threads.map(t => (
                <button key={t.id} onClick={() => setActive(t.id)} className={`whitespace-nowrap text-sm rounded-md px-2.5 h-9 border bg-white press hover:bg-[var(--color-brand-light)]/40 ${active === t.id ? "border-[var(--color-brand-primary)]" : ""}`}>
                  <MessagesSquare className="inline size-4 mr-1" />
                  {(t.title || "Untitled").slice(0, 40)}
                </button>
              ))}
              <Button variant="ghost" size="iconSm" onClick={() => active && delThread(active)} title="Delete"><Trash2 className="size-4" /></Button>
            </div>

            <div ref={scrollRef} className="overflow-y-auto rounded-2xl border bg-[var(--color-brand-light)]/40 p-3 space-y-3">
              {cur.messages.map((m, i) => {
                const matchedIds = (m.matched_contact_ids || []).filter(id => contactsById[id]);
                const matched = matchedIds.map(id => contactsById[id]);
                return (
                  <div key={i} className="space-y-2">
                    <div className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${m.role === "user" ? "bg-[var(--color-brand-light)] ml-auto" : "bg-white border"}`}>
                      {m.role === "user" ? m.content : <AssistantHeadline content={m.content} hasCards={matched.length > 0} />}
                    </div>
                    {m.role === "assistant" && matched.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <div className="text-xs uppercase tracking-wider text-muted-foreground">{matched.length} suggested people</div>
                          <button onClick={() => bulkShortlist(matched.map(a => a.id))} className="ml-auto chip pop" data-active={false}>
                            <ListPlus className="size-4" /> Save all to shortlist
                          </button>
                        </div>
                        <div className="grid gap-2 grid-cols-1">
                          {matched.map(a => {
                            const isShort = shortlist.includes(a.id);
                            const meta = m.matched_meta?.[a.id] || {};
                            const phone = a.phones?.[0]?.e164 || a.phone_primary?.e164 || "";
                            return (
                              <AiContactCard
                                key={a.id}
                                a={a}
                                meta={meta}
                                isShort={isShort}
                                phone={phone}
                                onShortlist={() => toggleShortOne(a.id)}
                                onTask={() => setTaskFor(a)}
                                onShare={() => setShareFor(a)}
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {busy && <div className="text-xs text-muted-foreground">Thinking…</div>}
            </div>

            <div className="flex gap-2 items-end bg-white rounded-2xl border p-2">
              <Textarea
                className="resize-none min-h-[46px] max-h-40 border-0 focus-ring rounded-xl"
                placeholder="Ask: best people to connect with if I'm…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              />
              <Button onClick={() => send()} disabled={busy || !input.trim()} variant="default" size="icon"><Send className="size-5" /></Button>
            </div>
          </div>
        )}
      </div>

      <TaskDialog open={!!taskFor} onOpenChange={(v) => !v && setTaskFor(null)} kind="callback" attendee={taskFor} onCreated={() => setTaskFor(null)} />
      <ShareDialog open={!!shareFor} onOpenChange={(v) => !v && setShareFor(null)} attendee={shareFor} />
    </AppShell>
  );
}

// Strip the structured per-person blocks from the assistant output so the bubble
// only shows the intro/outro lines. Cards render the per-person details themselves.
function AssistantHeadline({ content, hasCards }: { content: string; hasCards: boolean }) {
  if (!hasCards) {
    const lines = content.split("\n");
    return (
      <>
        {lines.map((ln, i) => {
          const html = ln.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
          return <div key={i} dangerouslySetInnerHTML={{ __html: html }} />;
        })}
      </>
    );
  }
  // With cards: keep only text BEFORE the first numbered item and AFTER the last.
  const firstIdx = content.search(/^\s*\d+\.\s/m);
  const intro = firstIdx >= 0 ? content.slice(0, firstIdx).trim() : "";
  // Heuristic: anything after the last numbered block that is plain prose (a question or follow-up).
  const tail = (() => {
    const blocks = content.split(/\n(?=\s*\d+\.\s)/);
    const last = blocks[blocks.length - 1];
    if (!last) return "";
    // strip the numbered item itself, keep prose after a blank line
    const m = last.match(/\n\s*\n([\s\S]+)$/);
    return (m ? m[1] : "").trim();
  })();
  return (
    <div className="space-y-2">
      {intro && <div>{intro}</div>}
      {tail && <div className="text-muted-foreground italic">{tail}</div>}
    </div>
  );
}

function AiContactCard({ a, meta, isShort, phone, onShortlist, onTask, onShare }: {
  a: Attendee; meta: { role?: string; why?: string; opener?: string }; isShort: boolean; phone: string;
  onShortlist: () => void; onTask: () => void; onShare: () => void;
}) {
  const [copied, setCopied] = useState(false);
  function copyOpener() {
    if (!meta.opener) return;
    navigator.clipboard.writeText(meta.opener).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  const role = meta.role || "";
  const roleColor = role === "CUSTOMER" ? "bg-[#fef3c7] text-[#92400e]" : role === "SOURCE" ? "bg-[#dcfce7] text-[#065f46]" : role === "BOTH" ? "bg-[#e0e7ff] text-[#3730a3]" : "bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]";
  return (
    <div className="rounded-2xl border bg-white p-3 space-y-2.5">
      <div className="flex items-center gap-3">
        <div className="size-10 rounded-full bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-sm overflow-hidden">
          {a.profile_picture_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={a.profile_picture_url} alt={a.name} loading="lazy" className="w-full h-full object-cover" />
            : a.name.split(" ").map(p => p[0]).slice(0, 2).join("")}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <div className="font-medium truncate">{a.name}</div>
            {role && <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${roleColor}`}>{role}</span>}
          </div>
          <div className="text-xs text-muted-foreground truncate">{a.company || a.profession || a.category}</div>
        </div>
        <Link href={`/contacts/${encodeURIComponent(a.id)}`} title="Open" className="size-8 rounded-md border bg-white grid place-items-center press hover:bg-[var(--color-brand-light)]/60"><ExternalLink className="size-4" /></Link>
      </div>
      {meta.why && (
        <div className="text-sm text-foreground/80 bg-[var(--color-brand-light)]/40 rounded-xl px-3 py-2">{meta.why}</div>
      )}
      {meta.opener && (
        <div className="rounded-xl border border-dashed border-[var(--color-brand-primary)]/40 p-3 space-y-2 bg-[var(--color-brand-bg)]">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Suggested opener</div>
          <div className="text-sm leading-relaxed">{meta.opener}</div>
          <div className="flex items-center gap-1.5">
            <button onClick={copyOpener} className="text-xs flex items-center gap-1 px-2 py-1 rounded-md border bg-white press hover:bg-[var(--color-brand-light)]/40">
              {copied ? <CheckCheck className="size-3.5 text-[var(--color-brand-primary)]" /> : <Copy className="size-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
            {phone && (
              <a href={whatsappLink(phone, meta.opener)} target="_blank" rel="noreferrer" onClick={() => track("wa", a.id, { source: "ai" })} className="text-xs flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--color-brand-primary)] text-white press">
                <MessageCircle className="size-3.5" /> Send on WhatsApp
              </a>
            )}
          </div>
        </div>
      )}
      {/* Standard 4-button row matching ContactCard (#8): Share / Meeting / WhatsApp / Call */}
      <div className="grid grid-cols-4 gap-1">
        <button title="Share" onClick={onShare} className="h-9 rounded-lg border bg-white grid place-items-center press hover:bg-[var(--color-brand-light)]/60"><Share2 className="size-4" /></button>
        <button title="Meeting" onClick={onTask} className="h-9 rounded-lg border bg-white grid place-items-center press hover:bg-[var(--color-brand-light)]/60"><Handshake className="size-4" /></button>
        <a
          title="WhatsApp"
          href={phone ? whatsappLink(phone, meta.opener || "") : "#"}
          target="_blank"
          rel="noreferrer"
          onClick={() => phone && track("wa", a.id, { source: "ai" })}
          className={`h-9 rounded-lg border bg-white flex items-center justify-center press ${!phone ? "opacity-40 pointer-events-none" : "hover:bg-[var(--color-brand-light)]/60"}`}
        >
          <MessageCircle className="size-4" />
        </a>
        <a title="Call" href={phone ? telLink(phone) : "#"} onClick={() => phone && track("call", a.id, { source: "ai" })} className={`h-9 rounded-lg border bg-white flex items-center justify-center press ${!phone ? "opacity-40 pointer-events-none" : "hover:bg-[var(--color-brand-light)]/60"}`}>
          <Phone className="size-4" />
        </a>
      </div>
      {/* Quick row underneath for Shortlist toggle (kept) */}
      <div className="flex items-center gap-1.5 pt-1">
        <button title={isShort ? "Saved" : "Shortlist"} onClick={onShortlist} className={`text-xs flex items-center gap-1 px-2 py-1 rounded-md border press ${isShort ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : "bg-white hover:bg-[var(--color-brand-light)]/60"}`}>
          {isShort ? <BookmarkCheck className="size-3.5 fill-current" /> : <Bookmark className="size-3.5" />}
          {isShort ? "Saved" : "Shortlist"}
        </button>
      </div>
    </div>
  );
}

// Rotating prompt chips — picks 4 random from a per-user pool every 5s with fade.
function pickFour(pool: string[]): string[] {
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, 4);
}

function RotatingChips({ onPick, pool }: { onPick: (s: string) => void; pool: string[] }) {
  const [chips, setChips] = useState<string[]>(() => pickFour(pool));
  const [fading, setFading] = useState(false);
  useEffect(() => {
    const id = setInterval(() => {
      setFading(true);
      setTimeout(() => {
        setChips(pickFour(pool));
        setFading(false);
      }, 250);
    }, 5000);
    return () => clearInterval(id);
  }, [pool]);
  return (
    <div className={`flex flex-wrap gap-2 transition-opacity duration-200 ${fading ? "opacity-0" : "opacity-100"}`}>
      {chips.map(s => (
        <button key={s} onClick={() => onPick(s)} className="chip pop">{s}</button>
      ))}
    </div>
  );
}
