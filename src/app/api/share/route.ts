import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { ATTENDEES } from "@/lib/data";
import { assertSameOrigin, parseBody, requireAuth, withErrors } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ShareSchema = z.object({
  to_user_id: z.string().trim().min(1).max(120),
  attendee_id: z.string().trim().min(1).max(120),
  kind: z.enum(["contact", "client", "explore"]).optional(),
  note: z.string().trim().max(2000).optional().nullable(),
});

export const GET = withErrors(async () => {
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  return NextResponse.json({
    inbox: await db.shared.inbox(auth.data.id),
    sent: await db.shared.sent(auth.data.id),
  });
});

export const POST = withErrors(async (req: Request) => {
  const csrf = await assertSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, ShareSchema);
  if (!body.ok) return body.res;
  const u = auth.data;
  const b = body.data;
  const att = ATTENDEES.find(x => x.id === b.attendee_id);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const kind = b.kind || "contact";
  await db.shared.create({
    id,
    from_user_id: u.id,
    to_user_id: b.to_user_id,
    attendee_id: b.attendee_id,
    kind,
    note: b.note ?? null,
    created_at: now,
  });
  await db.notifications.create({
    id: crypto.randomUUID(),
    user_id: b.to_user_id,
    kind: "shared",
    title: `${u.first_name || u.email} shared a contact`,
    body: `${att?.name || "A contact"} (${kind}) — ${att?.company || ""}`,
    payload: { attendee_id: b.attendee_id, from_user_id: u.id, kind },
    read: false,
    created_at: now,
  });
  return NextResponse.json({ ok: true });
});
