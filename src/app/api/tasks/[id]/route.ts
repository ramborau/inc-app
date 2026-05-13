import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiError, assertSameOrigin, parseBody, requireAuth, withErrors } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TaskPatchSchema = z.object({
  title: z.string().trim().min(1).max(280).optional(),
  notes: z.string().trim().max(4000).optional().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  slot: z.string().trim().max(40).optional().nullable(),
  kind: z.enum(["callback", "meeting", "todo", "action", "comm_pending"]).optional(),
  done: z.boolean().optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withErrors(async () => {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const auth = await requireAuth();
    if (!auth.ok) return auth.res;
    const { id } = await params;
    const cur = await db.tasks.findById(auth.data.id, id);
    if (!cur) return apiError("Not found", 404);
    const body = await parseBody(req, TaskPatchSchema);
    if (!body.ok) return body.res;
    const next = { ...cur, ...body.data } as typeof cur;
    await db.tasks.update(next);
    return NextResponse.json({ task: next });
  })(req);
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withErrors(async () => {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const auth = await requireAuth();
    if (!auth.ok) return auth.res;
    const { id } = await params;
    await db.tasks.remove(auth.data.id, id);
    return NextResponse.json({ ok: true });
  })(req);
}
