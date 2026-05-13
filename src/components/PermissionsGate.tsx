"use client";
import { useEffect, useState } from "react";
import { Camera, Bell, MapPin, Mic, Sparkles, X } from "lucide-react";
import { Button } from "./ui/button";

const FLAG = "inc_perms_v1";

type Status = "pending" | "granted" | "denied" | "skipped";

type Permission = {
  key: "camera" | "mic" | "notifications" | "geo";
  title: string;
  body: string;
  icon: any;
};

const PERMS: Permission[] = [
  { key: "camera", title: "Camera access", body: "To scan business cards and capture selfies for your profile and Pixar generation.", icon: Camera },
  { key: "mic", title: "Microphone", body: "For voice notes and voice search inside the AI assistant.", icon: Mic },
  { key: "notifications", title: "Notifications", body: "We'll ping you when a teammate shares a contact or a task is due.", icon: Bell },
  { key: "geo", title: "Location", body: "To highlight INC delegates near you and surface chapter introductions.", icon: MapPin },
];

async function requestPermission(p: Permission["key"]): Promise<Status> {
  try {
    if (p === "camera") {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      s.getTracks().forEach(t => t.stop());
      return "granted";
    }
    if (p === "mic") {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach(t => t.stop());
      return "granted";
    }
    if (p === "notifications") {
      if (!("Notification" in window)) return "skipped";
      const r = await Notification.requestPermission();
      return r === "granted" ? "granted" : "denied";
    }
    if (p === "geo") {
      if (!("geolocation" in navigator)) return "skipped";
      return await new Promise<Status>(resolve => {
        navigator.geolocation.getCurrentPosition(
          () => resolve("granted"),
          () => resolve("denied"),
          { timeout: 6000 },
        );
      });
    }
  } catch { return "denied"; }
  return "skipped";
}

export function PermissionsGate() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [statuses, setStatuses] = useState<Record<string, Status>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FLAG);
      if (!raw) {
        setOpen(true);
      }
    } catch {}
  }, []);

  function persistAndClose(final: Record<string, Status>) {
    try { localStorage.setItem(FLAG, JSON.stringify({ ts: Date.now(), statuses: final })); } catch {}
    setOpen(false);
  }

  if (!open) return null;
  const current = PERMS[step];
  const Icon = current.icon;

  async function allow() {
    const s = await requestPermission(current.key);
    const next = { ...statuses, [current.key]: s };
    setStatuses(next);
    if (step + 1 >= PERMS.length) persistAndClose(next);
    else setStep(step + 1);
  }
  function skip() {
    const next = { ...statuses, [current.key]: "skipped" as Status };
    setStatuses(next);
    if (step + 1 >= PERMS.length) persistAndClose(next);
    else setStep(step + 1);
  }
  function skipAll() {
    const next = { ...statuses };
    for (let i = step; i < PERMS.length; i++) next[PERMS[i].key] = "skipped";
    persistAndClose(next);
  }

  return (
    <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm grid place-items-center fade-in p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-5 space-y-4 drawer-enter">
        <div className="flex items-center gap-3">
          <div className="size-12 rounded-2xl bg-[var(--color-brand-primary)] grid place-items-center text-white">
            <Sparkles className="size-6" />
          </div>
          <div className="flex-1">
            <div className="font-display text-lg font-semibold">Set up INC ({step + 1}/{PERMS.length})</div>
            <div className="text-xs text-muted-foreground">A quick one-time setup.</div>
          </div>
          <button onClick={skipAll} className="size-9 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]" aria-label="Skip all"><X className="size-4" /></button>
        </div>

        <div className="rounded-2xl border bg-[var(--color-brand-light)]/40 p-4 flex items-start gap-3">
          <div className="size-10 rounded-xl bg-white grid place-items-center text-[var(--color-brand-dark)] shrink-0"><Icon className="size-5" /></div>
          <div className="space-y-1">
            <div className="font-semibold">{current.title}</div>
            <div className="text-sm text-muted-foreground">{current.body}</div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <button onClick={skip} className="text-sm text-muted-foreground underline">Not now</button>
          <Button onClick={allow}>Allow {current.title}</Button>
        </div>

        <div className="flex items-center gap-1.5 justify-center">
          {PERMS.map((_, i) => (
            <div key={i} className={`h-1.5 rounded-full transition-all ${i === step ? "w-8 bg-[var(--color-brand-primary)]" : "w-2 bg-[var(--color-brand-light)]"}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
