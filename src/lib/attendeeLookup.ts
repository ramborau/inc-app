// Resolve an INC or BNI attendee id to a { name, phone } prefill blob.
// Used by /bookings, /s/bookings, /v/bookings server pages so a `?id=<id>` URL
// in a WhatsApp / email template can pre-populate the booking form without
// requiring the sender to template the guest's name + phone separately.
//
// Hardened against common URL-corruption patterns we see in messaging clients:
// leading slashes, trailing punctuation, surrounding angle brackets, stray
// whitespace, and double-encoded values. 1,101 legitimate BNI ids start with
// "/", so we cannot blanket-strip slashes; we always try the value as-is first
// and only fall back to normalised candidates if the as-is lookup fails.

import { ATTENDEES, isIncId } from "@/lib/data";
import { findById as findBniById } from "@/lib/bni";

export type AttendeePrefill = { name?: string; phone?: string };

function pickAttendeeShape(a: any): AttendeePrefill {
  return {
    name: a?.name?.trim() || undefined,
    phone: a?.phone_primary?.e164 || a?.phones?.[0]?.e164 || undefined,
  };
}

function tryLookup(id: string): AttendeePrefill | null {
  if (!id) return null;
  if (isIncId(id)) {
    const a = ATTENDEES.find(x => x.id === id);
    if (a) return pickAttendeeShape(a);
  }
  const b = findBniById(id);
  if (b) return pickAttendeeShape(b);
  return null;
}

/**
 * Produce ordered candidate ids to try when the raw value didn't match.
 * Each entry strips one *suspected* artefact:
 *   - leading "/" (WhatsApp / Markdown often prepends a slash)
 *   - leading "//" (occasional double-slash)
 *   - surrounding angle brackets <id>
 *   - trailing punctuation (. , ; ) ] ")
 *   - double percent-encoding (id was %25-encoded somewhere upstream)
 * We keep the original first so legitimate slash-starting BNI ids still resolve.
 */
function candidatesFor(raw: string): string[] {
  const out: string[] = [];
  const push = (v: string) => {
    const t = v.trim();
    if (t && !out.includes(t)) out.push(t);
  };

  // Original (already-trimmed by caller).
  push(raw);

  // Strip a single leading slash (most common WhatsApp artefact).
  if (raw.startsWith("/")) push(raw.slice(1));
  // Strip a double leading slash.
  if (raw.startsWith("//")) push(raw.slice(2));

  // Strip surrounding angle brackets and any wrapping whitespace.
  const dewrapped = raw.replace(/^[<\s]+/, "").replace(/[>\s]+$/, "");
  push(dewrapped);
  if (dewrapped.startsWith("/")) push(dewrapped.slice(1));

  // Strip trailing punctuation that messengers append.
  const detail = raw.replace(/[.,;:!?)\]"'`]+$/, "");
  push(detail);
  if (detail.startsWith("/")) push(detail.slice(1));

  // Defensive double-decode (in case a templating layer percent-encoded twice).
  try {
    const decoded = decodeURIComponent(raw);
    if (decoded !== raw) {
      push(decoded);
      if (decoded.startsWith("/")) push(decoded.slice(1));
    }
  } catch { /* malformed encoding, ignore */ }

  return out;
}

export function prefillFromAttendeeId(rawId: string | undefined | null): AttendeePrefill {
  return resolveAttendeeId(rawId)?.prefill || {};
}

/**
 * Same lookup as prefillFromAttendeeId but also returns the *canonical* id
 * (i.e. the candidate that actually matched) and the source ("inc" or "bni").
 * Used by the booking pages to record link visits keyed by the real id.
 */
export function resolveAttendeeId(rawId: string | undefined | null): { id: string; source: "inc" | "bni"; prefill: AttendeePrefill } | null {
  if (!rawId) return null;
  const trimmed = String(rawId).trim();
  if (!trimmed) return null;
  for (const candidate of candidatesFor(trimmed)) {
    if (!candidate) continue;
    if (isIncId(candidate)) {
      const a = ATTENDEES.find(x => x.id === candidate);
      if (a) {
        return {
          id: candidate,
          source: "inc",
          prefill: {
            name: a.name?.trim() || undefined,
            phone: a.phone_primary?.e164 || a.phones?.[0]?.e164 || undefined,
          },
        };
      }
    }
    const b = findBniById(candidate);
    if (b) {
      return {
        id: candidate,
        source: "bni",
        prefill: {
          name: (b.name || "").trim() || undefined,
          phone: b.phone_primary?.e164 || b.phones?.[0]?.e164 || undefined,
        },
      };
    }
  }
  return null;
}
