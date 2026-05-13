import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { loadIndex, loadMeta, type BniIndexEntry } from "@/lib/bni";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function tokenize(q: string): string[] {
  return q.toLowerCase().split(/\s+/).filter(Boolean);
}

function matches(r: BniIndexEntry, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const hay = `${r.name} ${r.co} ${r.pr} ${r.ch} ${r.ci} ${r.rg}`.toLowerCase();
  return tokens.every(t => hay.includes(t));
}

export async function GET(req: Request) {
  const u = await readSession();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const chapter = (searchParams.get("chapter") || "").trim();
  const region = (searchParams.get("region") || "").trim();
  const city = (searchParams.get("city") || "").trim();
  const directorOnly = searchParams.get("director") === "1";
  const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "60", 10), 1), 200);
  const offset = Math.max(parseInt(searchParams.get("offset") || "0", 10), 0);

  const idx = loadIndex();
  const meta = loadMeta();
  const tokens = tokenize(q);

  let filtered: BniIndexEntry[] = idx;
  if (tokens.length || chapter || region || city || directorOnly) {
    filtered = idx.filter(r => {
      if (chapter && r.ch !== chapter) return false;
      if (region && r.rg !== region) return false;
      if (city && r.ci !== city) return false;
      if (directorOnly && !r.dir) return false;
      return matches(r, tokens);
    });
  }

  const total = filtered.length;
  const slice = filtered.slice(offset, offset + limit);

  return NextResponse.json({
    total,
    offset,
    limit,
    members: slice,
    meta_total: meta.total,
    chapters_count: meta.chapters.length,
  });
}
