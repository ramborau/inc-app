import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name: string) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map(p => p[0]?.toUpperCase() ?? "").join("");
}

export function whatsappLink(e164: string, message: string) {
  const num = e164.replace(/[^\d]/g, "");
  return `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
}

export function telLink(e164: string) {
  return `tel:${e164}`;
}

// ---------- Deterministic date/time formatters ----------
// Locale-pinned so server and client produce identical strings (no hydration mismatch).
const FIXED_LOCALE = "en-GB";
const _dShort = new Intl.DateTimeFormat(FIXED_LOCALE, { weekday: "short", day: "numeric", month: "short" });
const _dDate = new Intl.DateTimeFormat(FIXED_LOCALE, { day: "2-digit", month: "2-digit", year: "numeric" });
const _dDateTime = new Intl.DateTimeFormat(FIXED_LOCALE, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

export function fmtDate(iso: string | number | Date) {
  try { return _dShort.format(new Date(iso)); } catch { return ""; }
}
export function fmtDateNumeric(iso: string | number | Date) {
  try { return _dDate.format(new Date(iso)); } catch { return ""; }
}
export function fmtDateTime(iso: string | number | Date) {
  try { return _dDateTime.format(new Date(iso)); } catch { return ""; }
}
export function fmtRelative(iso: string | number | Date) {
  const d = new Date(iso);
  if (isNaN(+d)) return "";
  const ms = Date.now() - d.getTime();
  const m = Math.round(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 14) return `${days}d ago`;
  return fmtDateNumeric(d);
}
