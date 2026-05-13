"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Check, Info, AlertCircle, X } from "lucide-react";

type Toast = { id: number; title: string; body?: string; kind?: "ok" | "info" | "warn"; ttl?: number };
type Ctx = { show: (t: Omit<Toast, "id">) => void };

const ToastCtx = createContext<Ctx>({ show: () => {} });

export function useToast() { return useContext(ToastCtx); }

// Singleton fallback so non-context callers (lib/track, AppShell, etc.) can also surface toasts.
let _push: ((t: Omit<Toast, "id">) => void) | null = null;
export const toast = {
  show: (t: Omit<Toast, "id">) => _push?.(t),
  ok:   (title: string, body?: string) => _push?.({ kind: "ok", title, body }),
  info: (title: string, body?: string) => _push?.({ kind: "info", title, body }),
  warn: (title: string, body?: string) => _push?.({ kind: "warn", title, body }),
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);

  const show = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setItems(curr => [...curr, { id, ttl: 2400, ...t }]);
  }, []);

  useEffect(() => { _push = show; return () => { _push = null; }; }, [show]);

  // Auto-dismiss
  useEffect(() => {
    if (!items.length) return;
    const timers = items.map(i => setTimeout(() => {
      setItems(curr => curr.filter(x => x.id !== i.id));
    }, i.ttl || 2400));
    return () => timers.forEach(clearTimeout);
  }, [items]);

  return (
    <ToastCtx.Provider value={{ show }}>
      {children}
      <div className="fixed left-0 right-0 bottom-24 z-[100] pointer-events-none flex flex-col items-center gap-2 px-3" style={{ paddingBottom: "env(safe-area-inset-bottom, 0)" }}>
        {items.map(t => (
          <div key={t.id} className="pointer-events-auto max-w-sm w-full rounded-2xl bg-white shadow-xl border px-3.5 py-3 flex items-center gap-3 fade-in">
            <div className={`size-9 rounded-xl grid place-items-center text-white ${t.kind === "warn" ? "bg-amber-500" : t.kind === "info" ? "bg-[var(--color-brand-dark)]" : "bg-[var(--color-brand-primary)]"}`}>
              {t.kind === "warn" ? <AlertCircle className="size-5" /> : t.kind === "info" ? <Info className="size-5" /> : <Check className="size-5" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold leading-tight truncate">{t.title}</div>
              {t.body && <div className="text-xs text-muted-foreground truncate">{t.body}</div>}
            </div>
            <button onClick={() => setItems(curr => curr.filter(x => x.id !== t.id))} className="size-7 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60"><X className="size-3.5" /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
