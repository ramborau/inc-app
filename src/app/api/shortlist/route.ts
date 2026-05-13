import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertSameOrigin, parseBody, requireAuth, withErrors } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ShortlistToggleSchema = z.object({
  attendee_id: z.string().trim().min(1).max(120),
});

export const GET = withErrors(async () => {
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  return NextResponse.json({ list: await db.shortlist.list(auth.data.id) });
});

export const POST = withErrors(async (req: Request) => {
  const csrf = await assertSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  const body = await parseBody(req, ShortlistToggleSchema);
  if (!body.ok) return body.res;
  const { attendee_id } = body.data;
  const added = await db.shortlist.toggle(auth.data.id, attendee_id);
  await db.events.log({ user_id: auth.data.id, kind: added ? "favorite" : "unfavorite", attendee_id });
  return NextResponse.json({ list: await db.shortlist.list(auth.data.id), added });
});
