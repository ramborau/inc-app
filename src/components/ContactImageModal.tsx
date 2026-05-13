"use client";
import { X } from "lucide-react";
import { initials } from "@/lib/utils";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// Full-screen avatar lightbox. Opens when a contact card avatar is tapped.
// Portaled to document.body so the .attendee-card's content-visibility/transform
// can't trap our `position: fixed` inside its containing block.
export function ContactImageModal({
  open,
  onOpenChange,
  name,
  photoUrl,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  name: string;
  company?: string;
  category?: string;
  photoUrl?: string;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // ESC closes + lock body scroll while open.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onOpenChange(false);
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  if (!open || !mounted) return null;

  const overlay = (
    <div
      className="fixed inset-0 z-[2147483647] bg-black/95 fade-in grid place-items-center"
      onClick={() => onOpenChange(false)}
      role="dialog"
      aria-modal="true"
      aria-label={`${name} photo`}
    >
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onOpenChange(false); }}
        aria-label="Close"
        className="absolute top-[max(env(safe-area-inset-top,0px),16px)] right-4 z-10 size-12 rounded-full bg-white/15 hover:bg-white/25 text-white grid place-items-center press backdrop-blur"
      >
        <X className="size-6" />
      </button>

      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl}
          alt={name}
          onClick={(e) => e.stopPropagation()}
          className="w-[100vw] h-[100dvh] object-contain select-none"
          draggable={false}
        />
      ) : (
        <div
          onClick={(e) => e.stopPropagation()}
          className="size-[min(80vw,80dvh)] rounded-full bg-[var(--color-brand-light)] grid place-items-center font-display font-bold text-[var(--color-brand-dark)]"
          style={{ fontSize: "min(28vw, 28dvh)" }}
        >
          {initials(name)}
        </div>
      )}

      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute left-0 right-0 bottom-[max(env(safe-area-inset-bottom,0px),16px)] px-6 text-center text-white pointer-events-none"
      >
        <div className="text-base font-semibold tracking-tight drop-shadow-lg">{name}</div>
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}
