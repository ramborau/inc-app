// Shared formatting helpers for booking-confirmed messaging across channels
// (WhatsApp template + branded email). Keeps the strings consistent so the
// guest sees the same fancy date / slot phrasing on every channel.

const SLOT_NAMES: Record<string, string> = {
  "9-12": "Morning Slot",
  "12-3": "Afternoon Slot",
  "3-7": "Evening Slot",
  "7-9": "Night Slot",
};

const SLOT_LABELS: Record<string, string> = {
  "9-12": "9:00 AM – 12:00 PM",
  "12-3": "12:00 PM – 3:00 PM",
  "3-7": "3:00 PM – 7:00 PM",
  "7-9": "7:00 PM – 9:00 PM",
};

function ordinal(n: number): string {
  if (n > 3 && n < 21) return "th";
  switch (n % 10) {
    case 1: return "st";
    case 2: return "nd";
    case 3: return "rd";
    default: return "th";
  }
}

/** "2026-05-15" → "15th May". Locale-pinned to en-IN month names. */
export function formatDateFriendly(yyyy_mm_dd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyy_mm_dd)) return yyyy_mm_dd;
  const [y, m, d] = yyyy_mm_dd.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const month = date.toLocaleString("en-IN", { month: "long", timeZone: "UTC" });
  return `${d}${ordinal(d)} ${month}`;
}

/** Friendly slot name like "Morning Slot" / "Afternoon Slot". */
export function slotName(slotId: string): string {
  return SLOT_NAMES[slotId] || slotId;
}

/** Slot time-range label like "12:00 PM – 3:00 PM". */
export function slotTimeLabel(slotId: string): string {
  return SLOT_LABELS[slotId] || slotId;
}

/** Combined "Afternoon Slot (12:00 PM – 3:00 PM)". Used for {{TIME}} in WA. */
export function slotTimeText(slotId: string): string {
  const name = slotName(slotId);
  const label = slotTimeLabel(slotId);
  return name === slotId ? label : `${name} (${label})`;
}

export const INC_LOCATION = "INC Jaipur 2026";
