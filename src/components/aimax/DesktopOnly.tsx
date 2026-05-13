"use client";
import { useEffect, useState } from "react";
import { Monitor, Sparkles } from "lucide-react";

/**
 * AImax desktop gate.
 * - Renders nothing during SSR.
 * - On mount, reads window.innerWidth.
 * - If < 1024 (lg), renders a centred "open on desktop" stub instead of children.
 */
export function DesktopOnly({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    setMounted(true);
    const check = () => setNarrow(window.innerWidth < 1024);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // SSR + first paint: render the warning by default to avoid hydration mismatch
  // on small screens. After mount we know the real width.
  if (!mounted || narrow) {
    return (
      <div className="min-h-[60vh] grid place-items-center px-6 py-10">
        <div className="max-w-md w-full rounded-3xl border bg-white shadow-sm p-7 text-center fade-in">
          <div className="size-14 mx-auto rounded-2xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] mb-4">
            <Sparkles className="size-7" />
          </div>
          <div className="font-display text-xl font-semibold leading-tight mb-1.5">AImax is best on a larger screen</div>
          <div className="text-sm text-muted-foreground leading-relaxed">
            Open this link on your laptop to use the full AImax suite — power filters, the India map, lead-gen and stats.
          </div>
          <div className="mt-5 inline-flex items-center gap-2 text-xs text-muted-foreground">
            <Monitor className="size-4" /> Recommended ≥ 1024px wide
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
