import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { userContextBlock } from "@/lib/aiContext";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Image generation via OpenRouter / Gemini 2.5 Flash Image (Nano Banana).
//
// Two pipelines:
//   - "edit" (default when only a prompt, or when prompt is a scene/background change)
//     → single-shot image-to-image. Faces and people are preserved.
//   - "stylize" (default when an input image is provided AND prompt asks for a style)
//     → vision-describe the input first, then text-to-image from the description.
//       Bypasses Gemini's identity-preservation lock so Pixar / cartoon / painted
//       transforms actually look transformed.
const OR_KEY = (process.env.OPENROUTER_API_KEY || "").trim();
const PRIMARY_MODEL = (process.env.OPENROUTER_IMAGE_MODEL || "google/gemini-2.5-flash-image").trim();
const FALLBACK_MODELS = ["google/gemini-2.5-flash-image-preview", "google/gemini-2.0-flash-exp:free"];
const MODEL_CANDIDATES = Array.from(new Set([PRIMARY_MODEL, ...FALLBACK_MODELS]));
const VISION_MODEL = (process.env.OPENROUTER_VISION_MODEL || "google/gemini-2.5-flash").trim();

const STYLE_KEYWORDS = /\b(pixar|disney|anime|cartoon|3d render|3d animated|comic|manga|illustration|sketch|oil painting|watercolor|caricature|chibi|stylize|stylise|artistic style|anime style|drawing|toon)\b/i;

type Mode = "edit" | "stylize";

export async function POST(req: Request) {
  try {
    const u = await readSession();
    if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!OR_KEY) {
      return NextResponse.json(
        { error: "AI image generation not configured", reason: "OPENROUTER_API_KEY missing" },
        { status: 503 },
      );
    }

    const body = await req.json();
    const prompt: string = String(body?.prompt || "").slice(0, 4000);
    const inputImage: string = body?.image || "";
    const attendee_id: string | null = body?.attendee_id || null;
    const caption: string = String(body?.caption || "").slice(0, 200);
    if (!prompt && !inputImage) return NextResponse.json({ error: "prompt or image required" }, { status: 400 });

    // Personalise the prompt: if it references "the user", inject their name.
    let personalisedPrompt = prompt;
    const fullName = `${u.first_name || ""} ${u.last_name || ""}`.trim();
    if (fullName && prompt && /\b(the user|the founder|me|myself)\b/i.test(prompt)) {
      personalisedPrompt = prompt.replace(/\bthe user\b/gi, fullName).replace(/\bthe founder\b/gi, fullName);
    }

    const explicitMode = body?.mode as Mode | undefined;
    const mode: Mode = explicitMode
      ?? (inputImage && STYLE_KEYWORDS.test(personalisedPrompt) ? "stylize" : "edit");

    const userBlock = await userContextBlock();

    let dataUrl: string | null = null;
    let usedModel = PRIMARY_MODEL;
    let lastError = "";
    let scenePrompt = personalisedPrompt;

    if (mode === "stylize" && inputImage) {
      // Step 1: rich identity-anchored description so re-render matches faces, beards,
      // sunglasses style, clothing patterns, and poses. Step 2: text-to-image WITHOUT
      // the input image — Gemini 2.5 Flash Image refuses to strongly stylize when an
      // input image is attached (it forces minimal-edit mode). The richer description
      // is what carries identity through to the regenerated cartoon.
      const desc = await describeImage(inputImage).catch(() => "");
      scenePrompt = desc
        ? `Render this scene in the following style: ${personalisedPrompt}\n\nSCENE TO RENDER:\n${desc}\n\nThe rendering must clearly be in the requested style (not photorealistic). Keep the composition, positions, and described features faithful.`
        : personalisedPrompt;
      ({ dataUrl, usedModel, lastError } = await generate({
        userBlock,
        prompt: scenePrompt,
        // intentionally NO inputImage — Gemini stylizes freely when image is absent
      }));
    } else {
      ({ dataUrl, usedModel, lastError } = await generate({
        userBlock,
        prompt: personalisedPrompt,
        inputImage: inputImage && inputImage.startsWith("data:image") ? inputImage : undefined,
      }));
    }

    if (!dataUrl) {
      return NextResponse.json({ error: "No image returned", detail: lastError, mode }, { status: 502 });
    }

    const id = crypto.randomUUID();
    await db.images.create({
      id,
      user_id: u.id,
      kind: "pixar",
      data_url: dataUrl,
      url: null,
      attendee_id,
      caption: caption || prompt.slice(0, 80),
      created_at: new Date().toISOString(),
    });
    await db.events.log({
      user_id: u.id,
      kind: "image_generated",
      attendee_id,
      meta: { prompt: prompt.slice(0, 200), model: usedModel, mode },
    });
    return NextResponse.json({ id, data_url: dataUrl, model: usedModel, mode });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed";
    console.error("[ai/image]", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

async function describeImage(dataUrl: string): Promise<string> {
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${OR_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://inc-app-nine.vercel.app",
      "X-Title": "BotPe INC",
    },
    body: JSON.stringify({
      model: VISION_MODEL,
      temperature: 0.2,
      max_tokens: 500,
      messages: [
        {
          role: "system",
          content:
            "You describe a reference image so a downstream image-generation model can faithfully re-render the SAME people in a new style. " +
            "Be concrete and identity-anchored: for each person specify position (left/center/right), approximate age, gender, ethnicity, exact hair (length, parting, color), facial hair (clean-shaven, stubble, full beard, mustache shape), eye-line, expression. " +
            "For accessories: exact sunglass style (aviator, wayfarer, round) and frame color. " +
            "For clothing: exact colour, style (polo, button-down, t-shirt), and any pattern/checks. " +
            "For pose: how they're standing, arms, body angle, framing (head-and-shoulders, half body, full body). " +
            "Then describe background, lighting, and overall mood briefly. " +
            "Do NOT name anyone. Do NOT use the words 'photo' or 'photograph' — call it 'the scene'. Output ≤140 words, plain prose.",
        },
        {
          role: "user",
          content: [
            { type: "text", text: "Describe this reference image for a stylized re-render:" },
            { type: "image_url", image_url: { url: dataUrl } },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ] as any,
        },
      ],
    }),
  });
  if (!r.ok) throw new Error(`vision ${r.status}`);
  const j = await r.json();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const text = (j?.choices?.[0]?.message?.content as any) ?? "";
  if (typeof text === "string") return text.trim();
  if (Array.isArray(text)) return text.map((p: { text?: string }) => p?.text || "").join(" ").trim();
  return "";
}

async function generate(opts: { userBlock: string; prompt: string; inputImage?: string }): Promise<{ dataUrl: string | null; usedModel: string; lastError: string }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const userContent: any[] = [];
  const sysPrefix = opts.userBlock ? `${opts.userBlock}\n\nIMAGE PROMPT:\n` : "";
  userContent.push({ type: "text", text: sysPrefix + opts.prompt });
  if (opts.inputImage) {
    userContent.push({ type: "image_url", image_url: { url: opts.inputImage } });
  }

  let lastError = "";
  for (const model of MODEL_CANDIDATES) {
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OR_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://inc-app-nine.vercel.app",
        "X-Title": "BotPe INC",
      },
      body: JSON.stringify({
        model,
        modalities: ["image", "text"],
        messages: [{ role: "user", content: userContent }],
      }),
    });
    if (!r.ok) {
      lastError = `${model} → ${r.status}: ${(await r.text()).slice(0, 300)}`;
      if (r.status === 404 || r.status === 400) continue;
      return { dataUrl: null, usedModel: model, lastError };
    }
    const j = await r.json();
    const candidate = extractImageDataUrl(j);
    if (candidate) {
      return { dataUrl: candidate, usedModel: model, lastError: "" };
    }
    lastError = `${model} → no image in response`;
  }
  return { dataUrl: null, usedModel: PRIMARY_MODEL, lastError };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractImageDataUrl(j: any): string | null {
  try {
    const choice = j?.choices?.[0];
    const msg = choice?.message;
    if (!msg) return null;

    // Shape A: message.images = [{ image_url: { url: "data:..." } }]
    const imgs = msg.images;
    if (Array.isArray(imgs) && imgs.length) {
      const u = imgs[0]?.image_url?.url || imgs[0]?.url || imgs[0]?.b64_json;
      if (typeof u === "string") {
        if (u.startsWith("data:image")) return u;
        if (u.length > 200 && /^[A-Za-z0-9+/=]+$/.test(u.slice(0, 80))) return `data:image/png;base64,${u}`;
      }
    }

    // Shape B: message.content is an array with image parts
    const content = msg.content;
    if (Array.isArray(content)) {
      for (const part of content) {
        if (part?.type === "image_url" && part?.image_url?.url) return part.image_url.url;
        if (part?.type === "output_image" && part?.image_url?.url) return part.image_url.url;
        if (part?.type === "image" && part?.source?.data) return `data:${part.source.media_type || "image/png"};base64,${part.source.data}`;
      }
    }

    // Shape C: message.content is a text containing a data URL
    if (typeof content === "string") {
      const m = content.match(/data:image\/[a-zA-Z]+;base64,[A-Za-z0-9+/=]+/);
      if (m) return m[0];
    }

    return null;
  } catch { return null; }
}
