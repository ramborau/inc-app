// Outbound message permissions.
//
// Per product owner directive: WhatsApp + Email *send* API calls (actual outbound
// network requests) are gated to Rahul only for now. Sachin and Vrushasen can
// still compose, preview, copy, and open wa.me links manually, but the server
// will refuse to spend on outbound API send on their behalf.
//
// To enable Sachin / Vrushasen later, add their user ids to OUTBOUND_SEND_ALLOWLIST.

import { NextResponse } from "next/server";

export const OUTBOUND_SEND_ALLOWLIST: ReadonlySet<string> = new Set([
  "u_rahul",
]);

export function canSendOutbound(userId: string | null | undefined): boolean {
  if (!userId) return false;
  return OUTBOUND_SEND_ALLOWLIST.has(userId);
}

/** Convenience for API routes — returns a 403 JSON response if not allowed. */
export function requireOutboundOrForbid(userId: string | null | undefined): NextResponse | null {
  if (canSendOutbound(userId)) return null;
  return NextResponse.json(
    {
      error: "Outbound disabled for this account",
      detail: "WhatsApp + Email send is restricted. You can still compose and copy messages manually.",
      code: "OUTBOUND_LOCKED",
    },
    { status: 403 }
  );
}
