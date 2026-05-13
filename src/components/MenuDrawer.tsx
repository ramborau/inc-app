"use client";
import Link from "next/link";
import {
  Users, Handshake, ListChecks, Phone, IdCard, Share2, BarChart3, Image as ImageIcon,
  Sparkles, FileText, Settings, X, ScanLine, BadgeCheck, MousePointerClick,
} from "lucide-react";

type Group = { title: string; items: { label: string; href: string; icon: any; emphasis?: boolean; desktopOnly?: boolean }[] };

const GROUPS: Group[] = [
  {
    title: "Networking",
    items: [
      { label: "Contacts",  href: "/contacts",            icon: Users },
      { label: "BNI",       href: "/bni",                 icon: BadgeCheck, emphasis: true },
      { label: "AImax",     href: "/aimax",               icon: Sparkles, emphasis: true, desktopOnly: true },
      { label: "Best matches", href: "/contacts?view=top", icon: Sparkles },
      { label: "Scan card", href: "/scan",                icon: ScanLine },
      { label: "Scanned",   href: "/scanned",             icon: IdCard },
      { label: "Shared",    href: "/shared",              icon: Share2 },
    ],
  },
  {
    title: "Activity",
    items: [
      { label: "Meetings",  href: "/tasks?tab=meetings",  icon: Handshake },
      { label: "Calls",     href: "/tasks?tab=calls",     icon: Phone },
      { label: "Todos",     href: "/tasks?tab=todos",     icon: ListChecks },
      { label: "Tracking",  href: "/tracking",            icon: MousePointerClick, emphasis: true },
      { label: "Stats",     href: "/stats",               icon: BarChart3 },
      { label: "Gallery",   href: "/gallery",             icon: ImageIcon },
    ],
  },
  {
    title: "AI & Tools",
    items: [
      { label: "Ask AI",         href: "/ai",      icon: Sparkles },
      { label: "WA templates",   href: "/me",      icon: FileText },
      { label: "Profile",        href: "/me",      icon: Settings },
    ],
  },
];

export function MenuDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm grid place-items-end sm:place-items-center fade-in" onClick={() => onOpenChange(false)}>
      <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl drawer-enter overflow-hidden max-h-[85vh] flex flex-col">
        <div className="px-5 py-4 flex items-center gap-3 border-b">
          <div className="size-9 rounded-xl overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/app.png" alt="" className="w-full h-full object-cover" />
          </div>
          <div className="flex-1">
            <div className="font-display text-lg font-semibold leading-tight">Menu</div>
            <div className="text-xs text-muted-foreground">Jump to anywhere in the app</div>
          </div>
          <button onClick={() => onOpenChange(false)} className="size-9 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60"><X className="size-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0) + 12px)" }}>
          {GROUPS.map(g => (
            <section key={g.title} className="space-y-1.5">
              <div className="text-xs uppercase tracking-wider text-muted-foreground px-1">{g.title}</div>
              <div className="grid grid-cols-3 gap-2">
                {g.items.map(it => {
                  const Icon = it.icon;
                  return (
                    <Link
                      key={it.label}
                      href={it.href}
                      onClick={() => onOpenChange(false)}
                      className={`rounded-2xl border bg-white p-3 flex-col items-center gap-1.5 press hover:border-[var(--color-brand-primary)] ${it.emphasis ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-light)]/40" : ""} ${it.desktopOnly ? "hidden lg:flex" : "flex"}`}
                    >
                      <div className={`size-10 rounded-xl grid place-items-center ${it.emphasis ? "bg-[var(--color-brand-dark)] text-white" : "bg-[var(--color-brand-light)] text-[var(--color-brand-dark)]"}`}>
                        <Icon className="size-5" />
                      </div>
                      <span className="text-xs font-medium leading-tight text-center">{it.label}</span>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
