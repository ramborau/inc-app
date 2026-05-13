"use client";
import * as React from "react";

// Lazy-loaded canvas-confetti so it never bloats the main bundle.
// Fires 3 staggered bursts when `show` becomes true.
type Props = { show: boolean; onDone?: () => void };

export default function Confetti({ show, onDone }: Props) {
  const lastShow = React.useRef(false);

  React.useEffect(() => {
    if (!show || lastShow.current) {
      lastShow.current = show;
      return;
    }
    lastShow.current = true;
    let cancelled = false;
    (async () => {
      try {
        const mod = await import("canvas-confetti");
        const confetti = mod.default || (mod as any);
        const colors = ["#00c307", "#075e54", "#fbbf24"];
        const fire = (originY: number) => {
          if (cancelled) return;
          confetti({
            particleCount: 200,
            spread: 80,
            startVelocity: 35,
            origin: { x: 0.5, y: originY },
            colors,
            scalar: 1.05,
            ticks: 220,
          });
        };
        fire(0.6);
        setTimeout(() => fire(0.5), 250);
        setTimeout(() => fire(0.4), 500);
        setTimeout(() => onDone?.(), 1500);
      } catch {
        onDone?.();
      }
    })();
    return () => { cancelled = true; };
  }, [show, onDone]);

  return null;
}
