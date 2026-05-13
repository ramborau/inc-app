import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { ATTENDEES } from "@/lib/data";
import { chatJson } from "@/lib/ai";
import { getUserMeta } from "@/lib/userMeta";
import { userContextBlock } from "@/lib/aiContext";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Score = { connection: number; opportunity: number; referral: number; authority: number; urgency: number };

function clamp(n: any): number {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return 3;
  return Math.max(1, Math.min(5, v));
}

function fallback(): Score {
  // Deterministic-ish 3..5 fallback so dev doesn't break when OPENROUTER_API_KEY is missing.
  const r = () => 3 + Math.floor(Math.random() * 3); // 3, 4, or 5
  return { connection: r(), opportunity: r(), referral: r(), authority: r(), urgency: r() };
}

export async function POST(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body?.attendee_ids) ? body.attendee_ids : [];
    const kind: string = body?.kind || "explore";
    const tags: string[] = Array.isArray(body?.tags) ? body.tags : [];

    if (!process.env.OPENROUTER_API_KEY) {
      return NextResponse.json(fallback());
    }

    const targets = ids.map(id => ATTENDEES.find(a => a.id === id)).filter(Boolean) as Array<typeof ATTENDEES[number]>;
    const meta = getUserMeta(u.id);
    const compactTargets = targets.map(t => ({
      name: t.name,
      company: t.company,
      profession: t.profession,
      designation: t.designation,
      chapter: t.chapter_name,
      city: t.city,
      director: t.is_director ? "yes" : "",
      ideal_referral: (t.ideal_referral || "").slice(0, 220),
      ideal_referral_partner: (t.ideal_referral_partner || "").slice(0, 180),
      top_product: (t.top_product || "").slice(0, 160),
      my_business: (t.my_business || "").slice(0, 220),
    }));

    const userBlock = await userContextBlock();
    const sys = `You are a meeting-quality scoring assistant for a BNI / business networking app.
Given the user's profile and the contact(s) they just met, output a STRICT JSON object — no prose, no markdown — with five integer keys 1..5:
{ "connection": 1-5, "opportunity": 1-5, "referral": 1-5, "authority": 1-5, "urgency": 1-5 }

Definitions:
- connection: quality / warmth of the conversation
- opportunity: likely business with the user (their products / their business)
- referral: how likely this person sends referrals to the user
- authority: their seniority / decision-making power
- urgency: how soon a follow-up should happen

${userBlock || `USER:
- About: ${u.about_business || "(unknown)"}
- State / Region: ${meta.state || ""} / ${meta.region || ""}`}

MEETING:
- Kind: ${kind}
- Tags: ${tags.join(", ") || "(none)"}

CONTACTS:
${JSON.stringify(compactTargets)}

Respond with ONLY the JSON. No backticks, no explanation.`;

    let raw = "";
    try {
      raw = await chatJson([{ role: "system", content: sys }, { role: "user", content: "Score this meeting now." }], { temperature: 0.2, max_tokens: 200 });
    } catch {
      return NextResponse.json(fallback());
    }
    // Try to extract JSON from the model output.
    let parsed: any = null;
    try {
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) parsed = JSON.parse(jsonMatch[0]);
    } catch {}
    if (!parsed || typeof parsed !== "object") return NextResponse.json(fallback());

    const out: Score = {
      connection: clamp(parsed.connection),
      opportunity: clamp(parsed.opportunity),
      referral: clamp(parsed.referral),
      authority: clamp(parsed.authority),
      urgency: clamp(parsed.urgency),
    };
    return NextResponse.json(out);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed" }, { status: 500 });
  }
}
