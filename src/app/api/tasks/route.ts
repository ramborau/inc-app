import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiError, assertSameOrigin, parseBody, requireAuth, withErrors } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TaskCreateSchema = z.object({
  attendee_id: z.string().trim().min(1).max(120).optional().nullable(),
  kind: z.enum(["callback", "meeting", "todo", "action", "comm_pending"]).optional(),
  title: z.string().trim().min(1).max(280),
  notes: z.string().trim().max(4000).optional().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  slot: z.string().trim().max(40).optional().nullable(),
  /** ISO datetime — when the cron should fire the reminder. */
  remind_at: z.string().datetime().optional().nullable(),
});

export const GET = withErrors(async () => {
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  return NextResponse.json({ tasks: await db.tasks.all(auth.data.id) });
});

export const POST = withErrors(async (req: Request) => {
  const csrf = await assertSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, TaskCreateSchema);
  if (!body.ok) return body.res;
  const b = body.data;
  const t = {
    id: crypto.randomUUID(),
    user_id: auth.data.id,
    attendee_id: b.attendee_id ?? null,
    kind: b.kind || "todo",
    title: b.title,
    notes: b.notes ?? null,
    date: b.date || new Date().toISOString().slice(0, 10),
    slot: b.slot ?? null,
    done: false,
    created_at: new Date().toISOString(),
    remind_at: b.remind_at ?? null,
    reminder_status: (b.remind_at ? "pending" : null) as "pending" | null,
  };
  await db.tasks.create(t);
  return NextResponse.json({ task: t });
});
