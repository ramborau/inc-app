import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { callOpenRouter } from "@/lib/ai";
import { assertSameOrigin, parseBody, requireAuth, withErrors } from "@/lib/api";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Either a single `image` (legacy single-shot) or an `images` array (multi-upload).
// Server tolerates both for backwards compat; multi mode runs OCR on each then merges.
const ScanSchema = z.object({
  image: z.string().regex(/^data:image\//).max(8_000_000).optional(),
  images: z.array(z.string().regex(/^data:image\//).max(8_000_000)).min(1).max(8).optional(),
}).refine(b => !!b.image || (b.images && b.images.length > 0), { message: "image or images required" });

const SYS_PROMPT = `You are extracting contact details from a photo of a business card. Return a strict JSON object with these keys (omit unknown):
- name (string)
- company (string)
- role (string)
- emails (string[])
- phones (string[]; in international/E.164 if possible)
- website (string)
- address (string)
- city (string)
- state (string)
- country (string)
- raw_text (string of all readable text on the card)
Return only the JSON, no commentary.`;

type CardData = {
  name?: string;
  company?: string;
  role?: string;
  emails?: string[];
  phones?: string[];
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  raw_text?: string;
};

async function ocrOne(image: string): Promise<{ ok: true; data: CardData } | { ok: false; error: string }> {
  try {
    const r = await callOpenRouter(
      [
        { role: "system", content: SYS_PROMPT },
        { role: "user", content: [
          { type: "text", text: "Extract contact details from this business card." },
          { type: "image_url", image_url: { url: image } },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ] as any } as any,
      ],
      { temperature: 0.0, max_tokens: 700 }
    );
    const j = await r.json();
    const rawText = j.choices?.[0]?.message?.content ?? "";
    const cleaned = rawText.trim().replace(/^```json\s*|^```\s*|```$/g, "").trim();
    try {
      const parsed = JSON.parse(cleaned) as CardData;
      return { ok: true, data: parsed };
    } catch {
      return { ok: true, data: { raw_text: rawText } };
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "OCR failed" };
  }
}

/**
 * Merge multiple business-card OCR results into one record.
 * - Scalar fields take the first non-empty value (front-of-card wins for name/company).
 * - Arrays (emails, phones) are unioned + deduped (case-insensitive).
 * - raw_text concatenates all images so nothing is lost.
 */
function mergeCards(cards: CardData[]): CardData {
  const SCALARS: (keyof CardData)[] = ["name", "company", "role", "website", "address", "city", "state", "country"];
  const out: CardData = {};
  for (const k of SCALARS) {
    for (const c of cards) {
      const v = (c[k] as string | undefined)?.trim();
      if (v) { (out[k] as string) = v; break; }
    }
  }
  const seenEmail = new Set<string>();
  const emails: string[] = [];
  for (const c of cards) {
    for (const e of c.emails || []) {
      const key = e.trim().toLowerCase();
      if (key && !seenEmail.has(key)) { seenEmail.add(key); emails.push(e.trim()); }
    }
  }
  if (emails.length) out.emails = emails;

  const seenPhone = new Set<string>();
  const phones: string[] = [];
  for (const c of cards) {
    for (const p of c.phones || []) {
      const key = p.replace(/\D/g, "");
      if (key && !seenPhone.has(key)) { seenPhone.add(key); phones.push(p.trim()); }
    }
  }
  if (phones.length) out.phones = phones;

  const rawParts = cards.map(c => c.raw_text || "").filter(Boolean);
  if (rawParts.length) out.raw_text = rawParts.join("\n\n---\n\n");
  return out;
}

export const POST = withErrors(async (req: Request) => {
  const csrf = await assertSameOrigin(req);
  if (csrf) return csrf;
  const auth = await requireAuth();
  if (!auth.ok) return auth.res;
  const u = auth.data;

  // Scan calls OpenRouter Vision on every image. Cap at 20 batches/min/user.
  const rl = await checkRateLimit({ scope: "ai:scan", limit: 20, windowSec: 60 }, u.id);
  if (!rl.ok) return rl.res;

  const body = await parseBody(req, ScanSchema);
  if (!body.ok) return body.res;

  const images: string[] = body.data.images && body.data.images.length
    ? body.data.images
    : [body.data.image!];

  // Run OCR in parallel for fast multi-shot scans.
  const results = await Promise.all(images.map(img => ocrOne(img)));
  const successful = results.filter(r => r.ok).map(r => (r as { ok: true; data: CardData }).data);
  const ocrFailed = successful.length === 0;
  const ocrError = ocrFailed ? (results.find(r => !r.ok) as { ok: false; error: string } | undefined)?.error : undefined;

  const merged: CardData = ocrFailed
    ? { raw_text: results.map(r => (r as { ok: false; error: string }).error || "").join("\n") }
    : mergeCards(successful);

  const id = crypto.randomUUID();
  await db.scanned.create({
    id,
    user_id: u.id,
    data: merged,
    image: images[0] || null,
    images,
    ocr_count: successful.length,
    starred: false,
    shortlisted: false,
    created_at: new Date().toISOString(),
  });
  await db.events.log({
    user_id: u.id,
    kind: "scan",
    meta: { name: merged?.name, company: merged?.company, ocr_failed: ocrFailed, image_count: images.length },
  });
  return NextResponse.json({
    id,
    data: merged,
    ocr_failed: ocrFailed,
    ocr_error: ocrError,
    image_count: images.length,
    ocr_count: successful.length,
  });
});
