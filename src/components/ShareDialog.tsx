"use client";
import { BottomDrawer, BottomDrawerContent, BottomDrawerHeader, BottomDrawerTitle } from "./ui/bottom-drawer";
import { Button } from "./ui/button";
import { Share2, ArrowRight, Users, Briefcase, Compass } from "lucide-react";
import type { Attendee } from "@/lib/data";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { sfx } from "@/lib/sounds";

const KINDS = [
  { id: "contact", label: "Contact", icon: Users, hint: "general intro" },
  { id: "client", label: "Client", icon: Briefcase, hint: "potential customer" },
  { id: "explore", label: "Explore", icon: Compass, hint: "worth exploring" },
] as const;

type Peer = { id: string; first_name: string; last_name: string };

export function ShareDialog({
  open, onOpenChange, attendee, onShared,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  attendee: Attendee | null;
  onShared?: () => void;
}) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [recipient, setRecipient] = useState<string | null>(null);
  const [kind, setKind] = useState<typeof KINDS[number]["id"]>("contact");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRecipient(null); setKind("contact"); setDone(false);
    fetch("/api/share/peers").then(r => r.json()).then(d => setPeers(d.peers || []));
  }, [open]);

  async function send() {
    if (!attendee || !recipient) return;
    setBusy(true);
    const r = await fetch("/api/share", {
      method: "POST",
      body: JSON.stringify({ to_user_id: recipient, attendee_id: attendee.id, kind }),
      headers: { "Content-Type": "application/json" },
    });
    setBusy(false);
    if (r.ok) {
      sfx.ding();
      setDone(true);
      onShared?.();
      setTimeout(() => onOpenChange(false), 700);
    }
  }

  if (!attendee) return null;
  return (
    <BottomDrawer open={open} onOpenChange={onOpenChange}>
      <BottomDrawerContent>
        <BottomDrawerHeader>
          <BottomDrawerTitle className="flex items-center gap-2"><Share2 className="size-5" /> Share contact</BottomDrawerTitle>
          <div className="text-sm text-muted-foreground">Share <b>{attendee.name}</b> with a peer</div>
        </BottomDrawerHeader>

        <div className="px-5 pt-3 pb-6 space-y-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Send to</div>
          <div className={cn("grid gap-2", peers.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
            {peers.map(p => (
              <button key={p.id} onClick={() => setRecipient(p.id)} className={cn("control-46 rounded-xl border bg-white px-3 flex items-center gap-2 press", recipient === p.id ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : "")}>
                <div className="size-8 rounded-full grid place-items-center text-white text-xs font-semibold" style={{ background: "var(--color-brand-alt)" }}>
                  {p.first_name[0] || ""}
                </div>
                <div className="flex-1 text-left">
                  <div className="font-medium leading-none">{p.first_name}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="text-xs uppercase tracking-wider text-muted-foreground pt-1">Type</div>
          <div className="grid grid-cols-3 gap-2">
            {KINDS.map(k => {
              const Icon = k.icon;
              return (
                <button key={k.id} onClick={() => setKind(k.id)} className={cn("control-46 rounded-xl border bg-white flex flex-col items-center justify-center text-xs press", kind === k.id ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]" : "")}>
                  <Icon className="size-4 mb-0.5" />
                  <span className="font-medium">{k.label}</span>
                </button>
              );
            })}
          </div>

          <Button onClick={send} disabled={busy || !recipient || done} className="w-full">
            {done ? "Sent ✓" : busy ? "Sending..." : <>Share <ArrowRight className="size-4" /></>}
          </Button>
        </div>
      </BottomDrawerContent>
    </BottomDrawer>
  );
}
