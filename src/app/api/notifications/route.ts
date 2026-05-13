import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { assertSameOrigin, requireAuth, withErrors } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors(async () => {
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  const items = await db.notifications.list(auth.data.id);
  return NextResponse.json({ items, unread: await db.notifications.unreadCount(auth.data.id) });
});

export const PUT = withErrors(async (req: Request) => {
  const csrf = await assertSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  await db.notifications.markAllRead(auth.data.id);
  return NextResponse.json({ ok: true });
});
