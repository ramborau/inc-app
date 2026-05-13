import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertSameOrigin, parseBody, requireAuth, withErrors } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BulkSchema = z.object({
  attendee_ids: z.array(z.string().trim().min(1).max(120)).min(1).max(500),
});

export const POST = withErrors(async (req: Request) => {
  const csrf = await assertSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, BulkSchema);
  if (!body.ok) return body.res;
  const ids = Array.from(new Set(body.data.attendee_ids));
  let added = 0;
  let skipped = 0;
  for (const id of ids) {
    const wasNew = await db.shortlist.add(auth.data.id, id);
    if (wasNew) {
      added++;
      await db.events.log({ user_id: auth.data.id, kind: "favorite", attendee_id: id, meta: { source: "aimax-leads-bulk" } });
    } else {
      skipped++;
    }
  }
  return NextResponse.json({ ok: true, added, skipped, list: await db.shortlist.list(auth.data.id) });
});
