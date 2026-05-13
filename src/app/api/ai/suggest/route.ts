import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { buildContext, generateSuggestions } from "@/lib/aiAgent";
import { userContextBlock } from "@/lib/aiContext";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  // Convenience: same as POST without regen — return open suggestions only.
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const list = await db.aiSuggestions.list(u.id, "open");
    return NextResponse.json({ suggestions: list });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const regenerate = !!body?.regenerate;

    // If we already have open suggestions and the caller didn't ask to regen,
    // just return them.
    let existing = await db.aiSuggestions.list(u.id, "open");
    if (existing.length > 0 && !regenerate) {
      return NextResponse.json({ suggestions: existing });
    }
    if (regenerate) {
      // Soft-clear current open suggestions so the new batch replaces them.
      await db.aiSuggestions.clearOpen(u.id);
    }

    const ctx = await buildContext(u.id);
    const userBlock = await userContextBlock();
    const generated = await generateSuggestions(ctx, userBlock);
    const now = new Date().toISOString();
    const persisted: any[] = [];
    for (const s of generated) {
      const id = "sug_" + crypto.randomUUID();
      await db.aiSuggestions.create({
        id, user_id: u.id,
        kind: s.kind, contact_id: s.contact_id || undefined,
        title: s.title, body: s.body, action: s.action,
        created_at: now,
      });
      persisted.push({ id, kind: s.kind, contact_id: s.contact_id || null, title: s.title, body: s.body, action: s.action, status: "open", created_at: now });
    }
    return NextResponse.json({ suggestions: persisted });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
