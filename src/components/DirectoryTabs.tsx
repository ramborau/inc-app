"use client";
import Link from "next/link";
import { Users, BadgeCheck } from "lucide-react";

/**
 * Two-tab segmented control that swaps between the INC delegate list
 * (/contacts — small curated set) and the full BNI India directory
 * (/bni — all ~71K members). Selecting a tab is a route navigation, so
 * each list owns its own data source — they NEVER mix.
 */
export function DirectoryTabs({ active }: { active: "inc" | "bni" }) {
  const baseTab =
    "flex-1 h-11 rounded-lg flex items-center justify-center gap-2 text-sm font-medium press transition-colors";
  const on = "bg-[var(--color-brand-primary)] text-white shadow";
  const off = "text-muted-foreground hover:bg-[var(--color-brand-light)]/40";
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl border bg-white p-1">
      <Link href="/contacts" prefetch={false} className={`${baseTab} ${active === "inc" ? on : off}`}>
        <Users className="size-4" /> INC
      </Link>
      <Link href="/bni" prefetch={false} className={`${baseTab} ${active === "bni" ? on : off}`}>
        <BadgeCheck className="size-4" /> BNI
      </Link>
    </div>
  );
}
