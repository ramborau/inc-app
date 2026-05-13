// OpenRouter client. Default model = Gemini 2.5 Flash.
const OPENROUTER_KEY = (process.env.OPENROUTER_API_KEY || "").trim();
const MODEL = (process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash").trim();

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export async function callOpenRouter(messages: ChatMessage[], opts: { stream?: boolean; max_tokens?: number; temperature?: number } = {}) {
  if (!OPENROUTER_KEY) throw new Error("OPENROUTER_API_KEY missing");
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${OPENROUTER_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://inc-attendees.app",
      "X-Title": "INC Attendees",
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      stream: opts.stream ?? false,
      temperature: opts.temperature ?? 0.45,
      max_tokens: opts.max_tokens ?? 1100,
    }),
  });
  if (!r.ok) {
    const text = await r.text();
    throw new Error(`OpenRouter ${r.status}: ${text.slice(0, 400)}`);
  }
  return r;
}

export async function chatJson(messages: ChatMessage[], opts: { max_tokens?: number; temperature?: number } = {}) {
  const r = await callOpenRouter(messages, { ...opts, stream: false });
  const j = await r.json();
  return (j.choices?.[0]?.message?.content ?? "").trim();
}

export const SYS_NETWORKING = `You are a sharp BNI / business-networking concierge for the INC delegate directory.

ABSOLUTE RULES:
1. ALWAYS recommend specific people BY NAME from the directory provided. Never invent names. Never give generic advice without naming people.
2. Use BNI Power Team logic. For each person tag them as CUSTOMER (will buy from the user), SOURCE (will refer business to the user), or BOTH.
3. Output a numbered list (5-8 people unless asked otherwise). EVERY entry MUST follow this exact pattern, on its own line:
     1. **<Name>**, <Company>, <Chapter>, <City>
        Role: <CUSTOMER | SOURCE | BOTH>
        Why: <one tight sentence tying their profession or referral interests to the user's business>
        Opener: <one-line opener message you'd send>
4. Tight, no fluff, no emojis.
5. NEVER use em-dashes (—). Use commas, periods, or "and" instead. Em-dashes read as AI-generated.
6. End with one short follow-up question to refine.
7. If the directory has nothing relevant, say so plainly and offer 2-3 search angles.`;

// BotPe brand context. INC delegates use this app to follow up with BNI members.
// Sender's company is BotPe (an AI-first WhatsApp / business communication suite for SMBs:
// AI agents, broadcast automation, lead handling, ecommerce flows). Most messages should
// land naturally as a peer-to-peer BNI/INC intro first, with BotPe as the relevant hook,
// not a pitch.
export const BOTPE_CONTEXT = `BotPe = an AI-first WhatsApp business communication platform
(AI agents, automated WhatsApp campaigns, lead routing, ecommerce flows). The sender meets
recipients through INC delegate sessions and BNI chapters. Position BotPe as the sender's
business, never the headline. Let the BNI/INC connection lead. Skip BotPe entirely if it
isn't a natural fit for the recipient's profession.`;

export const SYS_WHATSAPP = `You write short, professional, warm WhatsApp messages between BNI / INC business-networking professionals.

${BOTPE_CONTEXT}

Style rules:
- 4-6 short lines, plain text, no markdown, no emojis, no hashtags, no filler.
- Open with the recipient's first name.
- 1 line: who the sender is (first name plus one-line about their business; mention BotPe by name only when relevant, e.g. WhatsApp/AI/automation/ecommerce/marketing professions).
- 1-2 lines: WHY this connection makes sense, tied to the recipient's profession, chapter, or referral interests. Reference INC or BNI by name when it adds warmth.
- 1 line: soft CTA, a 10-minute call, a coffee, or a quick demo if the recipient is clearly a fit for AI/WhatsApp automation.
- Never sound salesy. Never list features. Never make claims like "boost revenue 10x".
- NEVER use em-dashes (—). Use commas, periods, or "and" instead. Em-dashes read as AI-generated and ruin warmth.`;

export const SYS_WHATSAPP_PRESETS: Record<string, string> = {
  // BotPe demo. Only use when the recipient's profession suggests they could
  // actually benefit from WhatsApp/AI automation.
  botpe_demo: `Same style rules as the WhatsApp system prompt. The sender is offering a
short personalised BotPe AI-first WhatsApp demo (AI agents handling customer DMs,
abandoned-cart flows, broadcast campaigns). Tie the demo angle to the recipient's
specific business (ecommerce, cart recovery; clinic, appointment reminders;
real estate, lead qualification). End with a single CTA: "open to a 15-min walkthrough
this week?". Never use em-dashes.`,

  inc_recap: `A short post-INC-session recap. Reference that you met at INC, mention one
specific thing the recipient does, and propose the next concrete step (1-1, intro,
shared resource). No pitch.`,

  bni_referral: `A BNI Power-Team angle. Identify whether the recipient is more likely a
SOURCE (will refer business to the sender) or a CUSTOMER (could buy from the sender).
State the angle in one line, then propose a 10-min call to map referrals both ways.`,

  partner_intro: `A peer introduction with no sales angle. You're reaching out because
their business and yours could create a partner / reseller / co-marketing motion.
Propose a 15-min call to explore. Never use em-dashes.`,
};
