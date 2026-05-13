"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X, Phone, MessageCircle, ExternalLink, Loader2, BadgeCheck } from "lucide-react";
import { initials, telLink, whatsappLink } from "@/lib/utils";
import { defaultWAGreeting } from "@/lib/wa";
import { isIncId } from "@/lib/data";

type Attendee = {
  id: string;
  name: string;
  company?: string;
  profession?: string;
  chapter_name?: string;
  city?: string;
  profile_picture_url?: string;
  phone?: string;
};

/**
 * Lightweight contact card popup. Fetches the attendee on open from the right
 * source (INC for `att_…`, BNI for `syn_…`). Use anywhere a contact name appears.
 */
export function ContactPopup({
  open, onOpenChange, attendeeId, fallback,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  attendeeId: string | null;
  fallback?: Partial<Attendee> | null;
}) {
  const [data, setData] = useState<Attendee | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !attendeeId) { setData(null); return; }
    const seed = fallback ? { id: attendeeId, name: fallback.name || "", ...fallback } as Attendee : null;
    if (seed) setData(seed);
    setBusy(true);
    const isBni = !isIncId(attendeeId);
    const url = isBni
      ? `/api/bni/profile/${encodeURIComponent(attendeeId)}`
      : `/api/contacts/lookup?ids=${encodeURIComponent(attendeeId)}`;
    fetch(url)
      .then(r => r.ok ? r.json() : null)
      .then((d) => {
        if (!d) return;
        const raw = isBni ? d.profile || d : (d.attendees || [])[0];
        if (!raw) return;
        const phones = raw.phones || (raw.phone ? [{ e164: raw.phone }] : []);
        setData({
          id: raw.id || attendeeId,
          name: raw.name || raw.co || "",
          company: raw.company || raw.pr || "",
          profession: raw.profession || raw.designation || "",
          chapter_name: raw.chapter_name || raw.ch || "",
          city: raw.city || raw.ci || "",
          profile_picture_url: raw.profile_picture_url || raw.image_url || raw.img || "",
          phone: phones?.[0]?.e164 || phones?.[0]?.raw || raw.phone || "",
        });
      })
      .catch(() => {})
      .finally(() => setBusy(false));
  }, [open, attendeeId]);

  if (!open || !attendeeId) return null;

  const a = data;
  const profileHref = isIncId(attendeeId)
    ? `/contacts/${encodeURIComponent(attendeeId)}`
    : `/bni/${encodeURIComponent(attendeeId)}`;

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/60 backdrop-blur-sm grid place-items-end sm:place-items-center fade-in"
      onClick={() => onOpenChange(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl drawer-enter overflow-hidden"
      >
        <div className="flex items-start gap-3 p-4 border-b">
          <div className="size-14 rounded-2xl bg-[var(--color-brand-light)] grid place-items-center text-[var(--color-brand-dark)] font-semibold overflow-hidden shrink-0">
            {a?.profile_picture_url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={a.profile_picture_url} alt={a.name} loading="lazy" className="w-full h-full object-cover" />
              : initials(a?.name || "?")}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-display text-lg font-semibold leading-tight truncate flex items-center gap-1.5">
              {a?.name || (busy ? "Loading…" : "Unknown contact")}
              {a && !isIncId(a.id) && <BadgeCheck className="size-4 text-[var(--color-brand-primary)] shrink-0" aria-label="BNI" />}
            </div>
            {a?.company && <div className="text-sm text-muted-foreground truncate">{a.company}</div>}
            {(a?.profession || a?.chapter_name || a?.city) && (
              <div className="text-xs text-muted-foreground truncate mt-0.5">
                {[a.profession, a.chapter_name, a.city].filter(Boolean).join(" · ")}
              </div>
            )}
          </div>
          <button onClick={() => onOpenChange(false)} className="size-9 rounded-full grid place-items-center hover:bg-[var(--color-brand-light)]/60 shrink-0" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>

        <div className="p-3 grid grid-cols-3 gap-2">
          <a
            href={a?.phone ? telLink(a.phone) : "#"}
            aria-disabled={!a?.phone}
            className={`h-12 rounded-xl border bg-white flex flex-col items-center justify-center gap-0.5 press ${!a?.phone ? "opacity-50 pointer-events-none" : "hover:bg-[var(--color-brand-light)]/40"}`}
          >
            <Phone className="size-4 text-[var(--color-brand-dark)]" />
            <span className="text-[10px] font-medium">Call</span>
          </a>
          <a
            href={a?.phone ? whatsappLink(a.phone, defaultWAGreeting(a, "card")) : "#"}
            target="_blank"
            rel="noopener"
            aria-disabled={!a?.phone}
            className={`h-12 rounded-xl border bg-white flex flex-col items-center justify-center gap-0.5 press ${!a?.phone ? "opacity-50 pointer-events-none" : "hover:bg-[var(--color-brand-light)]/40"}`}
          >
            <MessageCircle className="size-4 text-[var(--color-brand-dark)]" />
            <span className="text-[10px] font-medium">WhatsApp</span>
          </a>
          <Link
            href={profileHref}
            onClick={() => onOpenChange(false)}
            className="h-12 rounded-xl border bg-white flex flex-col items-center justify-center gap-0.5 press hover:bg-[var(--color-brand-light)]/40"
          >
            <ExternalLink className="size-4 text-[var(--color-brand-dark)]" />
            <span className="text-[10px] font-medium">View</span>
          </Link>
        </div>

        {busy && !a && (
          <div className="px-4 pb-4 flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Loading contact…
          </div>
        )}
      </div>
    </div>
  );
}
