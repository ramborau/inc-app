"use client";
import { Phone, MessageCircle, X } from "lucide-react";
import { lookupCountry } from "@/lib/countries";
import { telLink, whatsappLink } from "@/lib/utils";
import { defaultWAGreeting, type GreetingSource } from "@/lib/wa";

type P = { e164?: string; international?: string; raw?: string; phone_type?: string };

export function PhonePicker({
  open, onOpenChange, phones, intent, name, contact, source,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  phones: P[];
  intent: "call" | "wa";
  name?: string;
  contact?: { name?: string; company?: string; profession?: string; chapter_name?: string };
  source?: GreetingSource;
}) {
  if (!open) return null;
  const visible = phones.filter(p => p.e164);
  return (
    <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm grid place-items-end sm:place-items-center fade-in" onClick={() => onOpenChange(false)}>
      <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl drawer-enter overflow-hidden">
        <div className="px-5 py-4 flex items-center gap-3 border-b">
          <div className={`size-9 rounded-full grid place-items-center text-white ${intent === "call" ? "bg-[var(--color-brand-dark)]" : "bg-[var(--color-brand-primary)]"}`}>
            {intent === "call" ? <Phone className="size-5" /> : <MessageCircle className="size-5" />}
          </div>
          <div className="flex-1">
            <div className="font-semibold leading-tight">Pick a number</div>
            <div className="text-xs text-muted-foreground">{intent === "call" ? "Call" : "WhatsApp"}{name ? ` ${name}` : ""}</div>
          </div>
          <button onClick={() => onOpenChange(false)} className="size-9 rounded-md grid place-items-center hover:bg-[var(--color-brand-light)]/60"><X className="size-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          {visible.length === 0 && (
            <div className="text-sm text-muted-foreground text-center py-6">No phone numbers on file.</div>
          )}
          {visible.map((p, i) => {
            const country = lookupCountry(p.e164);
            const waMessage = defaultWAGreeting(contact || { name }, source || "card");
            const href = intent === "call" ? telLink(p.e164!) : whatsappLink(p.e164!, waMessage);
            return (
              <a
                key={i}
                href={href}
                target={intent === "wa" ? "_blank" : "_self"}
                rel={intent === "wa" ? "noreferrer" : undefined}
                onClick={() => onOpenChange(false)}
                className="w-full flex items-center gap-3 rounded-xl border bg-white p-3 press hover:border-[var(--color-brand-primary)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={country.flag} className="w-6 h-4 object-cover rounded-sm border" alt="" />
                <div className="flex-1 min-w-0">
                  <div className="font-mono text-sm truncate">{p.international || p.e164}</div>
                  {p.phone_type && <div className="text-[11px] text-muted-foreground capitalize">{p.phone_type.toLowerCase()}</div>}
                </div>
                <span className="text-[11px] uppercase font-semibold text-[var(--color-brand-dark)]">{intent === "call" ? "Call" : "WhatsApp"}</span>
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
