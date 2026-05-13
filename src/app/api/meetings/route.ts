import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertSameOrigin, parseBody, requireAuth, withErrors } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MeetingCreateSchema = z.object({
  attendee_ids: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
  attendee_id: z.string().trim().min(1).max(120).optional(),
  scanned_card_id: z.string().trim().max(120).optional().nullable(),
  kind: z.enum(["giver", "client", "explore"]).optional(),
  tags: z.array(z.string().trim().max(80)).max(40).optional(),
  scores: z.record(z.string(), z.number().min(0).max(10)).optional(),
  notes: z.string().trim().max(4000).optional(),
});

export const GET = withErrors(async () => {
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  return NextResponse.json({ meetings: await db.meetings.list(auth.data.id) });
});

export const POST = withErrors(async (req: Request) => {
  const csrf = await assertSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, MeetingCreateSchema);
  if (!body.ok) return body.res;
  const b = body.data;
  const id = crypto.randomUUID();
  const scores = b.scores || {};
  const total = Object.values(scores).reduce((s, v) => s + (Number(v) || 0), 0);
  const outcome = total >= 22 ? "power" : total >= 18 ? "strong" : total >= 11 ? "warm" : "low";
  const attendee_ids = b.attendee_ids?.length ? b.attendee_ids : (b.attendee_id ? [b.attendee_id] : []);
  await db.meetings.create({
    id,
    user_id: auth.data.id,
    attendee_ids,
    scanned_card_id: b.scanned_card_id ?? null,
    kind: b.kind || "explore",
    tags: b.tags || [],
    scores,
    total_score: total,
    outcome,
    notes: b.notes || "",
  });
  await db.events.log({
    user_id: auth.data.id,
    kind: "handshake",
    attendee_id: attendee_ids[0] || null,
    meta: { outcome, total, tags: b.tags },
  });
  return NextResponse.json({ id, total, outcome });
});
