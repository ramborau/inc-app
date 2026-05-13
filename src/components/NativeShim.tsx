"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";

// Lazy imports so this stays SSR-safe; both plugins are no-ops on web.
// CRITICAL: Capacitor's Web stub throws "Plugin.then() is not implemented on web"
// the moment you touch ANY method, so we must gate behind isNativePlatform().
let _appPlugin: any = null;
let _notifPlugin: any = null;
let _isNativeCached: boolean | null = null;

async function isNative(): Promise<boolean> {
  if (_isNativeCached !== null) return _isNativeCached;
  if (typeof window === "undefined") return false;
  try {
    const { Capacitor } = await import("@capacitor/core");
    _isNativeCached = !!Capacitor?.isNativePlatform?.();
  } catch {
    _isNativeCached = false;
  }
  return _isNativeCached;
}

async function getApp() {
  if (!(await isNative())) return null;
  if (_appPlugin) return _appPlugin;
  try { const m = await import("@capacitor/app"); _appPlugin = m.App; return _appPlugin; } catch { return null; }
}
async function getNotif() {
  if (!(await isNative())) return null;
  if (_notifPlugin) return _notifPlugin;
  try { const m = await import("@capacitor/local-notifications"); _notifPlugin = m.LocalNotifications; return _notifPlugin; } catch { return null; }
}

export function NativeShim({ userId }: { userId: string }) {
  const router = useRouter();
  const path = usePathname() || "/";
  const [exitToast, setExitToast] = useState(false);

  // Back-button handling: pop history; if at root, show "press again to exit" toast; second back within 2s exits.
  useEffect(() => {
    let mounted = true;
    let armed = false;
    let timer: any = null;

    (async () => {
      const App = await getApp();
      if (!App?.addListener || !mounted) return;
      const handle = await App.addListener("backButton", async ({ canGoBack }: { canGoBack: boolean }) => {
        if (canGoBack && window.history.length > 1 && path !== "/") {
          router.back();
          return;
        }
        if (armed) {
          // Second press within window → exit.
          try { await App.exitApp(); } catch {}
          return;
        }
        armed = true;
        setExitToast(true);
        clearTimeout(timer);
        timer = setTimeout(() => { armed = false; setExitToast(false); }, 2000);
      });
      return () => { handle?.remove?.(); };
    })();
    return () => { mounted = false; clearTimeout(timer); };
  }, [router, path]);

  // Notification action types & handlers.
  useEffect(() => {
    (async () => {
      const Notif = await getNotif();
      if (!Notif?.registerActionTypes) return;
      try {
        await Notif.requestPermissions();
        await Notif.registerActionTypes({
          types: [
            { id: "MEETING_REMINDER", actions: [{ id: "call", title: "Call" }, { id: "wa", title: "WhatsApp" }] },
            { id: "SHARED_CONTACT",   actions: [{ id: "open", title: "Open" }, { id: "wa", title: "WhatsApp" }] },
            { id: "TASK_DUE",         actions: [{ id: "done", title: "Mark done" }, { id: "snooze", title: "Snooze 10m" }] },
          ],
        });
        Notif.addListener("localNotificationActionPerformed", async (ev: any) => {
          const { actionId, notification } = ev || {};
          const data = notification?.extra || {};
          if (actionId === "call" && data.phone) {
            window.location.href = `tel:${data.phone}`;
          } else if (actionId === "wa" && data.phone) {
            const url = `https://wa.me/${String(data.phone).replace(/[^\d]/g, "")}${data.message ? `?text=${encodeURIComponent(data.message)}` : ""}`;
            window.open(url, "_system");
          } else if (actionId === "open" && data.href) {
            router.push(data.href);
          } else if (actionId === "done" && data.task_id) {
            fetch(`/api/tasks/${data.task_id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ done: true }) }).catch(() => {});
          } else if (actionId === "snooze" && data.task_id) {
            const at = new Date(Date.now() + 10 * 60 * 1000);
            await Notif.schedule({ notifications: [{ id: Math.floor(Math.random() * 2_000_000_000), title: notification.title, body: notification.body, schedule: { at }, actionTypeId: "TASK_DUE", extra: data }] });
          } else if (data.href) {
            router.push(data.href);
          }
        });
      } catch {}
    })();
  }, [router]);

  // Sync server-side scheduled notifications on app open.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const Notif = await getNotif();
      if (!Notif?.schedule) return;
      try {
        const r = await fetch("/api/notifications/sync");
        if (!r.ok) return;
        const d = await r.json();
        const items = (d.scheduled || []) as Array<{ id: number; title: string; body?: string; at?: string; type: string; extra?: any }>;
        if (!items.length || cancelled) return;
        await Notif.schedule({
          notifications: items.map(it => ({
            id: it.id,
            title: it.title,
            body: it.body || "",
            schedule: it.at ? { at: new Date(it.at) } : undefined,
            actionTypeId: it.type,
            extra: it.extra || {},
          })),
        });
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [userId]);

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 bottom-24 grid place-items-center z-[90] transition-all ${exitToast ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}
    >
      <div className="px-4 py-2.5 rounded-2xl bg-[var(--color-brand-dark)] text-white shadow-2xl text-sm font-medium">
        Press back again to exit
      </div>
    </div>
  );
}
