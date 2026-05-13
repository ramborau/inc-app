"use client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { initials } from "@/lib/utils";
import { LogOut, ListChecks, Bookmark, MessagesSquare, Camera, Sparkles, Search, X, Send, RefreshCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { CameraDialog } from "@/components/CameraDialog";
import { BottomDrawer, BottomDrawerContent, BottomDrawerHeader, BottomDrawerTitle } from "@/components/ui/bottom-drawer";
import type { Attendee } from "@/lib/data";
import { sfx } from "@/lib/sounds";
import Link from "next/link";
import { BarChart3, Image as ImageIcon } from "lucide-react";

const PIXAR_PROMPT = "Generate Pixar Style 3D Characters from Uploaded Picture preserving every person exactly as they appear in the original image. Keep all faces, hairstyles, facial features, beard details, skin tones, expressions, poses, clothing.";

export default function MeClient({ user, unread, counts }:
  { user: { id: string; first_name: string; last_name: string; email: string; about_business: string };
    unread: number;
    counts: { tasks: number; done: number; shortlist: number };
  }) {
  const [photo, setPhoto] = useState<string>("");
  const [camOpen, setCamOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Attendee[]>([]);
  const [picked, setPicked] = useState<Attendee | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentOk, setSentOk] = useState(false);

  // Restore last photo from localStorage so it persists between visits.
  useEffect(() => { try { const p = localStorage.getItem("me_photo") || ""; if (p) setPhoto(p); } catch {} }, []);
  useEffect(() => { try { if (photo) localStorage.setItem("me_photo", photo); } catch {} }, [photo]);

  useEffect(() => {
    if (!searchOpen) return;
    const t = setTimeout(() => {
      fetch(`/api/contacts/search?q=${encodeURIComponent(q)}&limit=12`)
        .then(r => r.json()).then(d => setResults(d.attendees || []));
    }, 200);
    return () => clearTimeout(t);
  }, [q, searchOpen]);

  const [genResult, setGenResult] = useState<string>("");
  async function generate() {
    if (!photo) return;
    setBusy(true); setSentOk(false); setGenResult("");
    try {
      const prompt = picked
        ? `${PIXAR_PROMPT} Include a Pixar 3D portrait of ${picked.name} alongside the user from the photo.`
        : PIXAR_PROMPT;
      const r = await fetch("/api/ai/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          image: photo,
          attendee_id: picked?.id || null,
          caption: picked ? `Pixar with ${picked.name}` : "Pixar portrait",
        }),
      });
      const d = await r.json();
      if (r.ok && d.data_url) {
        sfx.ding(); setSentOk(true); setGenResult(d.data_url);
      } else {
        // Fallback: still save the input photo + ping webhook so backstage automation can run
        await fetch("/api/images", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "pixar", data_url: photo, attendee_id: picked?.id || null, caption: picked ? `With ${picked.name}` : "Pixar request" }),
        }).catch(() => {});
        await fetch("/webhook", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "image_generation_request",
            prompt: PIXAR_PROMPT,
            image: photo,
            contact: picked,
            user: { id: user.id, name: user.first_name, email: user.email },
            ts: new Date().toISOString(),
          }),
        }).catch(() => {});
        setSentOk(true);
      }
    } finally { setBusy(false); }
  }

  return (
    <AppShell user={user} unread={unread} title="Me">
      <div className="space-y-3 fade-in">
        <div className="rounded-2xl border bg-white p-5 flex items-center gap-4">
          <button onClick={() => setCamOpen(true)} title="Open camera" className="size-16 rounded-full overflow-hidden grid place-items-center text-white relative press shadow" style={{ background: "var(--color-brand-alt)" }}>
            {photo ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt="You" className="w-full h-full object-cover" />
                <div className="absolute bottom-0 right-0 size-6 rounded-full bg-white text-[var(--color-brand-dark)] grid place-items-center border">
                  <Camera className="size-3.5" />
                </div>
              </>
            ) : (
              <Camera className="size-6" />
            )}
          </button>
          <div className="flex-1 min-w-0">
            <div className="font-display text-xl font-semibold">{user.first_name}</div>
            <div className="text-sm text-muted-foreground truncate">{user.email}</div>
            <div className="text-xs text-muted-foreground mt-0.5">Tap photo to capture or update</div>
          </div>
        </div>

        {photo && (
          <div className="rounded-2xl border bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-[var(--color-brand-primary)]" />
              <div className="text-sm font-semibold">Pixar-style portrait generator</div>
            </div>
            <div className="text-xs text-muted-foreground">
              Captured photo + an INC contact (optional) get sent to the generation pipeline at <code>/webhook</code> with the prompt below.
            </div>
            <div className="text-xs bg-[var(--color-brand-light)]/50 rounded-lg p-3 leading-relaxed">{PIXAR_PROMPT}</div>

            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setSearchOpen(true)} className="control-46 rounded-xl border bg-white px-3 flex items-center gap-2 press hover:border-[var(--color-brand-primary)]">
                <Search className="size-4" />
                <span className="text-sm truncate">{picked ? picked.name : "Pick a contact (optional)"}</span>
                {picked && <span onClick={(e) => { e.stopPropagation(); setPicked(null); }} className="ml-auto p-1 rounded hover:bg-muted"><X className="size-3.5" /></span>}
              </button>
              <Button onClick={() => setCamOpen(true)} variant="outline"><RefreshCcw className="size-4" /> New photo</Button>
            </div>
            <Button onClick={generate} disabled={busy} className="w-full">
              {busy ? "Generating…" : sentOk ? "Done ✓" : <>Generate <Send className="size-4" /></>}
            </Button>
            {genResult && (
              <div className="rounded-2xl border bg-white overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={genResult} alt="Generated" className="w-full" />
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <Stat icon={<ListChecks className="size-5" />} label="Tasks" value={counts.tasks} />
          <Stat icon={<MessagesSquare className="size-5" />} label="Done" value={counts.done} />
          <Stat icon={<Bookmark className="size-5" />} label="Shortlist" value={counts.shortlist} />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Link href="/stats" className="press rounded-2xl border bg-white p-3 flex items-center gap-3 hover:border-[var(--color-brand-primary)]">
            <div className="size-10 rounded-xl bg-[var(--color-brand-light)] grid place-items-center"><BarChart3 className="size-5 text-[var(--color-brand-dark)]" /></div>
            <div className="flex-1">
              <div className="font-semibold leading-tight">Stats</div>
              <div className="text-xs text-muted-foreground">Calls, scans, selfies</div>
            </div>
          </Link>
          <Link href="/gallery" className="press rounded-2xl border bg-white p-3 flex items-center gap-3 hover:border-[var(--color-brand-primary)]">
            <div className="size-10 rounded-xl bg-[var(--color-brand-light)] grid place-items-center"><ImageIcon className="size-5 text-[var(--color-brand-dark)]" /></div>
            <div className="flex-1">
              <div className="font-semibold leading-tight">Gallery</div>
              <div className="text-xs text-muted-foreground">All generated images</div>
            </div>
          </Link>
        </div>

        <div className="rounded-2xl border bg-white p-4 space-y-2">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">About my business</div>
          <div className="text-sm whitespace-pre-line">{user.about_business || "(empty)"}</div>
        </div>

        <Button asChild variant="outline" className="w-full"><a href="/api/auth/logout"><LogOut className="size-4" /> Sign out</a></Button>
      </div>

      <CameraDialog
        open={camOpen}
        onOpenChange={setCamOpen}
        title="Take your photo"
        facing="user"
        onCaptured={(d) => {
          setPhoto(d); sfx.ok();
          fetch("/api/images", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "selfie", data_url: d }) }).catch(() => {});
        }}
      />

      <BottomDrawer open={searchOpen} onOpenChange={setSearchOpen}>
        <BottomDrawerContent>
          <BottomDrawerHeader>
            <BottomDrawerTitle>Pick a contact</BottomDrawerTitle>
          </BottomDrawerHeader>
          <div className="px-4 pt-3 pb-6 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input className="pl-10" placeholder="Search name, company, profession…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
            </div>
            <div className="space-y-1.5 max-h-[55vh] overflow-y-auto">
              {results.length === 0 && <div className="text-sm text-muted-foreground p-3 text-center">Type to search the directory.</div>}
              {results.map(a => (
                <button key={a.id} onClick={() => { setPicked(a); setSearchOpen(false); }} className="w-full rounded-xl border bg-white p-2.5 flex items-center gap-3 press hover:border-[var(--color-brand-primary)]">
                  <div className="size-9 rounded-full bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold text-xs">{initials(a.name)}</div>
                  <div className="flex-1 text-left min-w-0">
                    <div className="font-medium truncate">{a.name}</div>
                    <div className="text-xs text-muted-foreground truncate">{a.company || a.profession}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </BottomDrawerContent>
      </BottomDrawer>
    </AppShell>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-2xl border bg-white p-3 flex flex-col items-center gap-1">
      <div className="size-9 rounded-xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)]">{icon}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-display text-lg font-semibold">{value}</div>
    </div>
  );
}
