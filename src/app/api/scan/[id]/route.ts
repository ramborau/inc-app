import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { apiError, assertSameOrigin, parseBody, requireAuth, withErrors } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ScanPatchSchema = z.object({
  data: z.record(z.string(), z.unknown()).optional(),
  starred: z.boolean().optional(),
  shortlisted: z.boolean().optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withErrors(async () => {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const auth = await requireAuth();
    if (!auth.ok) return auth.res;
    const { id } = await params;
    const body = await parseBody(req, ScanPatchSchema);
    if (!body.ok) return body.res;
    const next = await db.scanned.update(auth.data.id, id, body.data);
    if (!next) return apiError("Not found", 404);
    return NextResponse.json({ ok: true });
  })(req);
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withErrors(async () => {
    const csrf = await assertSameOrigin(req);
    if (csrf) return csrf;
    const auth = await requireAuth();
    if (!auth.ok) return auth.res;
    const { id } = await params;
    await db.scanned.remove(auth.data.id, id);
    return NextResponse.json({ ok: true });
  })(req);
}
