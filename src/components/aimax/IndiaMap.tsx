"use client";
import Link from "next/link";
import { ALL_INDIA_STATES, slugifyState, greenForCount } from "@/lib/aimax";
import { MapPin } from "lucide-react";

/**
 * Labeled-grid fallback for the India map.
 * Each state is a clickable colour-graded card. We picked this fallback per the
 * spec: ship a clean grid rather than a janky SVG with mismatched paths.
 */
export function IndiaMap({ counts }: { counts: Record<string, number> }) {
  const max = Math.max(1, ...ALL_INDIA_STATES.map(s => counts[s] || 0));
  return (
    <div className="rounded-3xl border bg-white p-5">
      <div className="flex items-center gap-2 mb-4">
        <div className="size-9 rounded-xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)]">
          <MapPin className="size-5" />
        </div>
        <div>
          <div className="font-display text-lg font-semibold leading-tight">India · member density</div>
          <div className="text-xs text-muted-foreground">BNI + INC combined per state — click to drill in.</div>
        </div>
        <div className="ml-auto flex items-center gap-2 text-[11px] text-muted-foreground">
          <span>Low</span>
          <span className="inline-block w-24 h-2 rounded-full" style={{ background: "linear-gradient(to right, #eef2ee, #00c307)" }} />
          <span>High</span>
        </div>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
        {ALL_INDIA_STATES.map(s => {
          const n = counts[s] || 0;
          const bg = greenForCount(n, max);
          const slug = slugifyState(s);
          const dense = n >= max * 0.4;
          return (
            <Link
              key={s}
              href={`/aimax/all?state=${encodeURIComponent(s)}`}
              className="rounded-xl border p-3 transition hover:shadow-md hover:-translate-y-0.5 hover:border-[var(--color-brand-primary)]"
              style={{ background: bg, color: dense ? "#ffffff" : "#0e1f1d" }}
              title={`${s}: ${n} members`}
              aria-label={`${s}: ${n} members`}
              data-slug={slug}
            >
              <div className="text-[11px] font-medium leading-tight mb-0.5 truncate">{s}</div>
              <div className="text-base font-bold leading-tight">{n.toLocaleString()}</div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
