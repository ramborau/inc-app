import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth";
import { ATTENDEES, isIncId } from "@/lib/data";
import { findById as findBniById, findSlimByIds } from "@/lib/bni";
import { chatJson, SYS_WHATSAPP, SYS_WHATSAPP_PRESETS } from "@/lib/ai";
import { userContextBlock } from "@/lib/aiContext";
import { checkRateLimit } from "@/lib/rateLimit";

type Recipient = {
  id: string;
  name: string;
  company: string;
  profession: string;
  category: string;
  city: string;
  chapter_name: string;
  ideal_referral: string;
  top_product: string;
  my_business: string;
  source: "inc" | "bni";
};

function resolveRecipient(id: string): Recipient | null {
  const a = ATTENDEES.find(x => x.id === id);
  if (a) {
    return {
      id: a.id,
      name: a.name,
      company: a.company || "",
      profession: a.profession || "",
      category: a.category || "",
      city: a.city || "",
      chapter_name: a.chapter_name || "",
      ideal_referral: a.ideal_referral || "",
      top_product: a.top_product || "",
      my_business: (a.my_business || "").slice(0, 400),
      source: "inc",
    };
  }
  if (!isIncId(id)) {
    const full = findBniById(id);
    if (full) {
      return {
        id,
        name: full.name || "",
        company: full.company || "",
        profession: full.profession || full.designation || "",
        category: full.category || "",
        city: full.city || "",
        chapter_name: full.chapter_name || "",
        ideal_referral: full.ideal_referral || "",
        top_product: full.top_product || "",
        my_business: (full.my_business || "").slice(0, 400),
        source: "bni",
      };
    }
    const slim = findSlimByIds([id])[0];
    if (slim) {
      return {
        id,
        name: slim.name,
        company: slim.company,
        profession: slim.profession,
        category: "",
        city: slim.city,
        chapter_name: slim.chapter_name,
        ideal_referral: "",
        top_product: "",
        my_business: "",
        source: "bni",
      };
    }
  }
  return null;
}

export async function POST(req: Request) {
  const u = await readSession();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = await checkRateLimit({ scope: "ai:wa-draft", limit: 60, windowSec: 60 }, u.id);
  if (!rl.ok) return rl.res;

  const body = await req.json().catch(() => ({}));
  const attendee_id: string = body?.attendee_id || "";
  const strategy: string = body?.strategy || "both";
  const preset: string = body?.preset || "";

  const a = resolveRecipient(attendee_id);
  if (!a) return NextResponse.json({ error: "Attendee not found" }, { status: 404 });

  const intent =
    strategy === "customer" ? "Position the recipient as a likely BUYER of the user's product/service."
    : strategy === "source" ? "Position the recipient as a likely SOURCE of referrals to the user (a Power Team partner)."
    : strategy === "intro" ? "A warm peer introduction; no sales angle."
    : "Identify the BEST mutual angle (customer, source, or both) and use that.";

  const channelLabel = a.source === "bni" ? "BNI member (met via INC outreach)" : "INC delegate";

  // Per-owner brand block. Sender-specific positioning makes WA drafts feel native
  // to each owner's business instead of always echoing BotPe.
  const BRAND_BY_OWNER: Record<string, string> = {
    u_rahul:
      "Default brand: BotPe. End-to-end Communication Automation for businesses across WhatsApp, Instagram DMs, RCS, Email, Voice Agents, and custom AI apps. INC is BotPe's networking sub-group inside BNI India; assume the recipient is a fellow INC/BNI member unless told otherwise. Important style rule: never use em-dashes in the message; write smooth natural English using commas and periods instead.",
    u_sachin:
      "Default brand: Dreamworld. Furniture-making machinery specialist (CNC routers, panel saws, edge banders, drilling, plywood cutters). 14+ years setting up modular kitchen, office and school furniture factories across India, with installation, training and phone support. INC is BotPe's networking sub-group inside BNI India. Important style rule: never use em-dashes in the message; write smooth natural English using commas and periods instead.",
    u_vrushasen:
      "Default brand: Admint. 28+ years in corporate & institutional stationery distribution, authorized for Kangaro and Pidilite. PAN-India logistics + 18-district Maharashtra network; annual rate contracts, bulk procurement, copier paper, staplers, cable ties, adhesives. INC is BotPe's networking sub-group inside BNI India. Important style rule: never use em-dashes in the message; write smooth natural English using commas and periods instead.",
  };
  const brandBlock = BRAND_BY_OWNER[u.id] || BRAND_BY_OWNER.u_rahul;

  const prompt = `Sender:
- Name: ${u.first_name || ""}
- Business / about: ${u.about_business || "(not provided)"}
- ${brandBlock}

Recipient (${channelLabel}):
- Name: ${a.name}
- Company: ${a.company}
- Profession: ${a.profession}
- Category: ${a.category}
- City/Chapter: ${a.city} / ${a.chapter_name}
- Ideal Referral: ${a.ideal_referral || "(none)"}
- Top Product: ${a.top_product || "(none)"}
- My Business (recipient): ${a.my_business || "(none)"}

Intent: ${intent}

Write a single WhatsApp message to the recipient.`;

  try {
    const userBlock = await userContextBlock();
    const presetBlock = preset && SYS_WHATSAPP_PRESETS[preset] ? `\n\nPreset focus:\n${SYS_WHATSAPP_PRESETS[preset]}` : "";
    const sys = (userBlock ? `${userBlock}\n\n` : "") + SYS_WHATSAPP + presetBlock;
    const message = await chatJson([
      { role: "system", content: sys },
      { role: "user", content: prompt },
    ], { temperature: 0.55, max_tokens: 350 });
    return NextResponse.json({ message, source: a.source, preset: preset || null });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "AI error" }, { status: 500 });
  }
}
