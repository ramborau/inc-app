"use client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Textarea, Input } from "./ui/input";
import { Sparkles, MessageCircle, RefreshCcw, FileText, Plus, Trash2, Save, Package, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Attendee } from "@/lib/data";
import { whatsappLink } from "@/lib/utils";
import { lookupCountry } from "@/lib/countries";
import { track } from "@/lib/track";

type Template = { id: string; name: string; kind: "message" | "package"; message: string; files: { name: string; url: string; kind?: string }[]; builtin?: boolean };
type Preset = "" | "botpe_demo" | "inc_recap" | "bni_referral" | "partner_intro";

// Read-only built-in templates available to every user. Surface as "BotPe presets"
// so brand voice is consistent without each delegate having to author them.
const BUILTIN_TEMPLATES: Template[] = [
  {
    id: "builtin_botpe_intro",
    name: "BotPe · INC intro",
    kind: "message",
    builtin: true,
    files: [],
    message:
      "Hi {{first}}, great meeting you at INC.\n\n" +
      "I'm with BotPe. We run end-to-end Communication Automation for businesses across WhatsApp, Instagram, RCS, Email, Voice Agents and custom AI apps, all on one stack.\n\n" +
      "Saw you're in {{company}}, could be a clean fit on the {{profession}} side.\n\n" +
      "Open to a 10-min call this week to see if we can help each other?",
  },
  {
    id: "builtin_botpe_demo",
    name: "BotPe · stack demo",
    kind: "message",
    builtin: true,
    files: [],
    message:
      "Hi {{first}}, sharing a quick BotPe walkthrough from our INC chat.\n\n" +
      "BotPe is a Communication Automation suite covering AI agents on WhatsApp + Instagram DMs, RCS rich messaging, Email sequencing, Voice Agents for calls, and custom AI apps when needed.\n\n" +
      "I'll tailor the demo to {{company}} so it's not generic.\n\n" +
      "Free for 15 mins this week?",
  },
  {
    id: "builtin_bni_referral",
    name: "BNI · referral angle",
    kind: "message",
    builtin: true,
    files: [],
    message:
      "Hi {{first}}, good connecting in BNI.\n\n" +
      "Quick thought: I run BotPe (Communication Automation across WhatsApp, Instagram, RCS, Email, Voice Agents, custom AI apps). Your {{profession}} clients are typically a clean Power-Team fit for us.\n\n" +
      "Would love to map referrals both ways. Happy to send 2-3 customers your way too.\n\n" +
      "10-min call this week?",
  },
  {
    id: "builtin_inc_recap",
    name: "INC · post-session recap",
    kind: "message",
    builtin: true,
    files: [],
    message:
      "Hi {{first}}, enjoyed the INC session.\n\n" +
      "What you shared about {{company}} stuck and I wanted to keep the thread going.\n\n" +
      "Anything I can send across (intro, resource, quick question)? Happy to be useful before any pitch.",
  },
];

const PRESETS: { key: Preset; label: string; hint: string }[] = [
  { key: "",              label: "Default",       hint: "Best mutual angle, BotPe only if it fits" },
  { key: "botpe_demo",    label: "BotPe demo",    hint: "Communication Automation stack walkthrough" },
  { key: "inc_recap",     label: "INC recap",     hint: "Post-INC follow-up, no pitch" },
  { key: "bni_referral",  label: "BNI referral",  hint: "Power-Team source/customer angle" },
  { key: "partner_intro", label: "Partner",       hint: "Co-marketing / reseller intro" },
];

export function WhatsAppDialog({ open, onOpenChange, attendee }: { open: boolean; onOpenChange: (v: boolean) => void; attendee: Attendee | null }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [strategy, setStrategy] = useState<"both" | "customer" | "source" | "intro">("both");
  const [preset, setPreset] = useState<Preset>("");
  const [tab, setTab] = useState<"ai" | "templates" | "compose">("ai");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<Template | null>(null);
  const [editing, setEditing] = useState<Partial<Template> | null>(null);
  const phone = attendee?.phones?.[0]?.e164 || attendee?.phone_primary?.e164 || "";
  const country = lookupCountry(phone);

  async function loadTemplates() {
    const r = await fetch("/api/wa-templates").then(r => r.json()).catch(() => ({ templates: [] }));
    setTemplates(r.templates || []);
  }

  async function generate() {
    if (!attendee) return;
    setBusy(true);
    try {
      const r = await fetch("/api/ai/whatsapp", {
        method: "POST",
        body: JSON.stringify({ attendee_id: attendee.id, strategy, preset: preset || undefined }),
        headers: { "Content-Type": "application/json" },
      });
      const d = await r.json();
      setText(d.message || "");
    } finally { setBusy(false); }
  }

  useEffect(() => {
    if (!open) return;
    loadTemplates();
    if (tab === "ai") generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, attendee?.id, strategy, preset, tab]);

  async function applyTemplate(t: Template) {
    setActiveTemplate(t);
    const filled = t.message
      .replace(/\{\{first\}\}/g, attendee?.name?.split(" ")[0] || "")
      .replace(/\{\{name\}\}/g, attendee?.name || "")
      .replace(/\{\{company\}\}/g, attendee?.company || "")
      .replace(/\{\{profession\}\}/g, attendee?.profession || "");
    setText(filled);
    setTab("compose");
  }

  async function saveTemplate() {
    if (!editing?.name || !editing?.message) return;
    if (editing.id) {
      await fetch(`/api/wa-templates/${editing.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(editing) });
    } else {
      await fetch("/api/wa-templates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(editing) });
    }
    setEditing(null);
    loadTemplates();
  }

  async function deleteTemplate(id: string) {
    if (!confirm("Delete template?")) return;
    await fetch(`/api/wa-templates/${id}`, { method: "DELETE" });
    loadTemplates();
  }

  function addFileFromUpload(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || "");
      setEditing(e => ({ ...(e || {}), files: [...((e?.files as any[]) || []), { name: file.name, url, kind: file.type }] }));
    };
    reader.readAsDataURL(file);
  }

  if (!attendee) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><MessageCircle className="size-5" /> WhatsApp · {attendee.name}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {(["ai","templates","compose"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)} data-active={tab === t} className={`chip pop`}>{t === "ai" ? "AI draft" : t === "templates" ? "Templates" : "Compose"}</button>
            ))}
          </div>

          {tab === "ai" && (
            <>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5 px-0.5">Message style</div>
                <div className="flex items-stretch gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
                  {PRESETS.map(p => {
                    const on = preset === p.key;
                    return (
                      <button
                        key={p.key || "default"}
                        onClick={() => setPreset(p.key)}
                        title={p.hint}
                        className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs press transition-all flex flex-col items-start text-left min-w-[112px] ${
                          on
                            ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-primary)]/10"
                            : "bg-white hover:bg-[var(--color-brand-light)]/40"
                        }`}
                      >
                        <span className="font-semibold leading-none">{p.label}</span>
                        <span className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{p.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(["both","customer","source","intro"] as const).map(s => (
                  <button key={s} onClick={() => setStrategy(s)} className={`control-46 rounded-xl border bg-white text-sm capitalize ${strategy === s ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)]/40" : ""}`}>
                    {s === "both" ? "Both" : s === "customer" ? "Sell to" : s === "source" ? "Get refs" : "Intro"}
                  </button>
                ))}
              </div>
              <div className="text-xs text-muted-foreground flex items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={country.flag} alt={country.name} className="w-5 h-3.5 object-cover rounded-sm border" />
                <span className="font-mono">{phone || "no phone on file"}</span>
              </div>
              <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-[180px]" placeholder={busy ? "Drafting message..." : "Your message"} />
              <div className="flex gap-2">
                <Button variant="outline" onClick={generate} disabled={busy}><RefreshCcw className="size-4" /> Regenerate</Button>
                <Button asChild variant="default" disabled={!phone || !text.trim()}>
                  <a href={phone ? whatsappLink(phone, text) : "#"} target="_blank" rel="noreferrer" onClick={() => track("wa", attendee.id, { source: "ai_draft" })}>
                    <Sparkles className="size-4" /> Open WhatsApp
                  </a>
                </Button>
              </div>
            </>
          )}

          {tab === "templates" && (
            <>
              {!editing && (
                <div className="space-y-3">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5">BotPe presets</div>
                    <div className="space-y-1.5">
                      {BUILTIN_TEMPLATES.map(t => (
                        <button
                          key={t.id}
                          onClick={() => applyTemplate(t)}
                          className="w-full rounded-xl border border-[var(--color-brand-primary)]/30 bg-[var(--color-brand-light)]/30 p-3 flex items-start gap-3 press hover:border-[var(--color-brand-primary)] text-left"
                        >
                          <div className="size-9 rounded-md bg-[var(--color-brand-primary)]/15 grid place-items-center text-[var(--color-brand-dark)] shrink-0">
                            <FileText className="size-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium truncate">{t.name}</div>
                            <div className="text-xs text-muted-foreground line-clamp-2">{t.message}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">My templates</div>
                    <Button variant="dark" size="sm" onClick={() => setEditing({ kind: "message", name: "", message: "Hi {{first}}, ", files: [] })}><Plus className="size-4" /> New</Button>
                  </div>
                  {templates.length === 0 && <div className="text-sm text-muted-foreground rounded-xl bg-[var(--color-brand-light)]/40 p-4 text-center">No custom templates yet. Use a BotPe preset above, or create your own with <code>{"{{first}}"}</code>, <code>{"{{name}}"}</code>, <code>{"{{company}}"}</code> as variables.</div>}
                  <div className="space-y-1.5">
                    {templates.map(t => (
                      <div key={t.id} className="rounded-xl border bg-white p-3 flex items-start gap-3">
                        <div className="size-9 rounded-md bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] shrink-0">
                          {t.kind === "package" ? <Package className="size-4" /> : <FileText className="size-4" />}
                        </div>
                        <button className="flex-1 text-left min-w-0" onClick={() => applyTemplate(t)}>
                          <div className="font-medium truncate">{t.name}</div>
                          <div className="text-xs text-muted-foreground line-clamp-2">{t.message}</div>
                          {t.files?.length > 0 && <div className="text-[11px] text-[var(--color-brand-dark)] mt-0.5">{t.files.length} file{t.files.length === 1 ? "" : "s"}</div>}
                        </button>
                        <button onClick={() => setEditing(t)} className="size-8 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60" title="Edit"><RefreshCcw className="size-4" /></button>
                        <button onClick={() => deleteTemplate(t.id)} className="size-8 rounded-md grid place-items-center hover:bg-red-50 text-red-600" title="Delete"><Trash2 className="size-4" /></button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {editing && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="text-xs uppercase tracking-wider text-muted-foreground flex-1">{editing.id ? "Edit template" : "New template"}</div>
                    <button onClick={() => setEditing(null)} className="size-8 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60"><X className="size-4" /></button>
                  </div>
                  <Input placeholder="Template name (e.g. AI Pricing Pack)" value={editing.name || ""} onChange={(e) => setEditing(s => ({ ...(s || {}), name: e.target.value }))} />
                  <div className="grid grid-cols-2 gap-2">
                    {(["message","package"] as const).map(k => (
                      <button key={k} onClick={() => setEditing(s => ({ ...(s || {}), kind: k }))} className={`control-46 rounded-xl border bg-white text-sm capitalize flex items-center justify-center gap-2 ${editing.kind === k ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)]/40" : ""}`}>
                        {k === "message" ? <FileText className="size-4" /> : <Package className="size-4" />} {k}
                      </button>
                    ))}
                  </div>
                  <Textarea placeholder="Hi {{first}}, ..." className="min-h-[140px]" value={editing.message || ""} onChange={(e) => setEditing(s => ({ ...(s || {}), message: e.target.value }))} />
                  <div className="space-y-2">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Files (will be opened separately to drop into WhatsApp)</div>
                    <input type="file" multiple onChange={(e) => Array.from(e.target.files || []).forEach(addFileFromUpload)} className="text-sm" />
                    {(editing.files || []).map((f, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs rounded-md border bg-white px-2 py-1.5">
                        <FileText className="size-3.5 shrink-0" />
                        <a href={f.url} target="_blank" rel="noreferrer" className="truncate flex-1">{f.name}</a>
                        <button onClick={() => setEditing(s => ({ ...(s || {}), files: (s?.files || []).filter((_: any, j: number) => j !== i) }))} className="text-red-600"><X className="size-3.5" /></button>
                      </div>
                    ))}
                  </div>
                  <Button onClick={saveTemplate} disabled={!editing.name || !editing.message} className="w-full"><Save className="size-4" /> Save template</Button>
                </div>
              )}
            </>
          )}

          {tab === "compose" && (
            <>
              {activeTemplate && (
                <div className="text-xs px-3 py-1.5 rounded-md bg-[var(--color-brand-light)]/60 inline-block">
                  Using template: <b>{activeTemplate.name}</b>
                  {activeTemplate.files?.length > 0 && <span className="ml-2 text-[var(--color-brand-dark)]">+ {activeTemplate.files.length} file(s)</span>}
                </div>
              )}
              <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-[180px]" placeholder="Your message" />
              {activeTemplate?.files && activeTemplate.files.length > 0 && (
                <div className="rounded-xl border border-dashed border-[var(--color-brand-primary)]/40 p-3 space-y-1.5 bg-[var(--color-brand-bg)]">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Attached files (open + share into WhatsApp)</div>
                  {activeTemplate.files.map((f, i) => (
                    <a key={i} href={f.url} target="_blank" rel="noreferrer" download={f.name} className="flex items-center gap-2 text-sm text-[var(--color-brand-dark)] underline truncate">
                      <FileText className="size-4 shrink-0" /> {f.name}
                    </a>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setTab("templates")}>← Templates</Button>
                <Button asChild variant="default" disabled={!phone || !text.trim()}>
                  <a href={phone ? whatsappLink(phone, text) : "#"} target="_blank" rel="noreferrer" onClick={() => track("wa", attendee.id, { source: "template" })}>
                    <Sparkles className="size-4" /> Open WhatsApp
                  </a>
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
