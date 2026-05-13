import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { loadMeta } from "@/lib/bni";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const u = await readSession();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(loadMeta());
}
