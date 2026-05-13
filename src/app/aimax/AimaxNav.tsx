"use client";
import Link from "next/link";
import { Sparkles, Globe, Users, SlidersHorizontal, Bot, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

type TabId = "dashboard" | "all" | "filters" | "leads" | "stats";

const TABS: { id: TabId; label: string; href: string; icon: any }[] = [
  { id: "dashboard", label: "Dashboard", href: "/aimax", icon: Sparkles },
  { id: "all", label: "All contacts", href: "/aimax/all", icon: Users },
  { id: "filters", label: "Power filters", href: "/aimax/filters", icon: SlidersHorizontal },
  { id: "leads", label: "AI leads", href: "/aimax/leads", icon: Bot },
  { id: "stats", label: "INC stats", href: "/aimax/stats", icon: BarChart3 },
];

export function AimaxNav({ active }: { active: TabId }) {
  return (
    <nav className="flex flex-wrap gap-1.5 rounded-2xl border bg-white p-1.5">
      {TABS.map(t => {
        const Icon = t.icon;
        const on = active === t.id;
        return (
          <Link
            key={t.id}
            href={t.href}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition",
              on
                ? "bg-[var(--color-brand-dark)] text-white shadow-sm"
                : "text-foreground hover:bg-[var(--color-brand-light)]/60"
            )}
          >
            <Icon className="size-4" />
            {t.label}
          </Link>
        );
      })}
      <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground px-2">
        <Globe className="size-3.5" /> AImax · desktop suite
      </span>
    </nav>
  );
}
