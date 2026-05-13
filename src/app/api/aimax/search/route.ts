import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { loadIndex, loadMeta } from "@/lib/bni";
import { applyAimaxFilters, type AimaxFilters } from "@/lib/aimaxFilter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const u = await readSession();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const f: AimaxFilters = body?.filters || {};
  const idx = loadIndex();
  const meta = loadMeta();
  const chapterCounts = new Map<string, number>(meta.chapters.map(c => [c.name, c.count]));
  const filtered = applyAimaxFilters(idx, chapterCounts, f);
  const offset = Math.max(0, f.offset || 0);
  const limit = Math.min(200, Math.max(20, f.limit || 60));
  const slice = filtered.slice(offset, offset + limit);
  return NextResponse.json({ total: filtered.length, offset, limit, members: slice });
}
