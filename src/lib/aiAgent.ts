// AI Agent foundation — computes next-best-action suggestions for a user.
//
// Inputs available:
//  - user.about_business
//  - last 50 events (call / wa / scan / favorite / image_generated …)
//  - last 10 meetings (with kind / outcome / scores)
//  - top 20 favorites (shortlist)
//
// Outputs:
//  - List of suggestion objects shaped like { kind, contact_id?, title, body, action }
//
// Comms execution is STUBBED. Accepting a `comm_draft` suggestion creates a
// task with kind: "comm_pending" so the user can manually send for now.
// WhatsApp Business API + SMTP wiring lands here later.

import { db, type User } from "./db";
import { ATTENDEES, type Attendee } from "./data";
import { chatJson } from "./ai";

export type AiSuggestionKind = "next_best_action" | "prospect_lead" | "task_proposal" | "comm_draft";
export type AiSuggestion = {
  kind: AiSuggestionKind;
  contact_id?: string;
  title: string;
  body: string;
  action: string; // short verb, e.g. "Call", "Send WA", "Schedule meeting"
};

type ContextBundle = {
  user: User;
  recentEvents: Array<{ kind: string; attendee_id?: string | null; created_at: string; meta?: any }>;
  recentMeetings: Array<{ id: string; kind: string; tags: string[]; outcome?: string; total_score?: number; attendee_ids: string[]; created_at: string }>;
  favorites: string[];
};

export async function buildContext(userId: string): Promise<ContextBundle> {
  const user = await db.users.findById(userId);
  if (!user) throw new Error("User not found");
  // Pull last 50 events across all kinds.
  const eventKinds = ["call", "wa", "scan", "selfie", "favorite", "unfavorite", "image_generated"];
  const recentEvents: ContextBundle["recentEvents"] = [];
  for (const k of eventKinds) {
    const rows = await db.events.recent(userId, k, 20) as any[];
    for (const r of rows) recentEvents.push({ kind: r.kind, attendee_id: r.attendee_id, created_at: r.created_at, meta: r.meta });
  }
  recentEvents.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
  const recentMeetings = (await db.meetings.list(userId) as any[]).slice(0, 10).map(m => ({
    id: m.id, kind: m.kind, tags: m.tags || [], outcome: m.outcome, total_score: m.total_score,
    attendee_ids: m.attendee_ids || [], created_at: m.created_at,
  }));
  const favorites = (await db.shortlist.list(userId)).slice(0, 20);
  return { user, recentEvents: recentEvents.slice(0, 50), recentMeetings, favorites };
}

function summariseContext(ctx: ContextBundle): string {
  const idToName = (id: string) => ATTENDEES.find(a => a.id === id)?.name || "(unknown)";
  const eventLines = ctx.recentEvents.slice(0, 20).map(e => `- ${e.kind}${e.attendee_id ? " " + idToName(e.attendee_id) : ""}`).join("\n");
  const meetingLines = ctx.recentMeetings.slice(0, 6).map(m => {
    const names = (m.attendee_ids || []).map(idToName).join(", ");
    return `- meeting ${m.kind} (${m.outcome || "n/a"}) with ${names} tags=[${(m.tags || []).join(",")}]`;
  }).join("\n");
  const favLines = ctx.favorites.slice(0, 10).map(idToName).map(n => `- ${n}`).join("\n");
  return `USER: ${ctx.user.first_name || ""} ${ctx.user.last_name || ""}
ABOUT: ${ctx.user.about_business || "(not provided)"}

RECENT EVENTS:
${eventLines || "(none)"}

RECENT MEETINGS:
${meetingLines || "(none)"}

FAVORITES (shortlist):
${favLines || "(none)"}`;
}

const SYS_AGENT = `You are an AI networking assistant for a BNI / business networking app.

Given the user's recent activity and profile, suggest 3-5 specific next-best-actions in a JSON array.
Each item MUST be an object with these keys:
- kind: one of "next_best_action" | "prospect_lead" | "task_proposal" | "comm_draft"
- contact_id: a directory contact id if the suggestion is about a specific person, otherwise empty string
- title: short single-line summary (under 60 chars)
- body: one or two tight sentences describing what to do and why
- action: a short verb like "Call", "Send WA", "Schedule meeting", "Add reminder"

Return ONLY a JSON array, no prose, no markdown.`;

function fallbackSuggestions(ctx: ContextBundle): AiSuggestion[] {
  // Deterministic-ish canned suggestions for dev when OPENROUTER_API_KEY is missing.
  const out: AiSuggestion[] = [];
  // Use the user's first favorite (if any) for a personalised-looking entry.
  const firstFav = ctx.favorites[0];
  if (firstFav) {
    const a = ATTENDEES.find(x => x.id === firstFav);
    if (a) out.push({
      kind: "next_best_action",
      contact_id: a.id,
      title: `Follow up with ${a.name}`,
      body: `${a.name} is on your shortlist (${a.company || a.profession}). Send a quick WA to keep the conversation alive.`,
      action: "Send WA",
    });
  }
  // Last meeting → schedule a 1:1
  const lastMeeting = ctx.recentMeetings[0];
  if (lastMeeting && lastMeeting.attendee_ids[0]) {
    const a = ATTENDEES.find(x => x.id === lastMeeting.attendee_ids[0]);
    if (a) out.push({
      kind: "task_proposal",
      contact_id: a.id,
      title: `Schedule a 1:1 with ${a.name}`,
      body: `You met ${a.name} recently (${lastMeeting.outcome || "logged"}). A 30-min follow-up is the natural next step.`,
      action: "Schedule meeting",
    });
  }
  out.push({
    kind: "prospect_lead",
    title: "Identify 3 new chapters to network with",
    body: "Browse top matches and shortlist 3 people from chapters you haven't touched yet.",
    action: "Browse contacts",
  });
  // Pad to 3
  while (out.length < 3) {
    out.push({
      kind: "next_best_action",
      title: "Update your About business",
      body: "Sharpening your profile makes AI matches dramatically better.",
      action: "Edit profile",
    });
  }
  return out.slice(0, 5);
}

export async function generateSuggestions(ctx: ContextBundle, userContext?: string): Promise<AiSuggestion[]> {
  if (!process.env.OPENROUTER_API_KEY) return fallbackSuggestions(ctx);
  const summary = summariseContext(ctx);
  // Provide a tiny pool of candidate contacts so the model can reference real ids.
  const candidatePool = [
    ...ctx.favorites,
    ...ctx.recentMeetings.flatMap(m => m.attendee_ids),
  ].filter(Boolean).slice(0, 30);
  const candidates = candidatePool.map(id => {
    const a = ATTENDEES.find(x => x.id === id);
    return a ? { id: a.id, name: a.name, company: a.company, profession: a.profession, chapter: a.chapter_name } : null;
  }).filter(Boolean);

  const sys = `${SYS_AGENT}

${userContext ? userContext + "\n\n" : ""}USER CONTEXT:
${summary}

CANDIDATE CONTACTS (use these contact_id values when suggesting actions for a known person):
${JSON.stringify(candidates)}`;

  let raw = "";
  try {
    raw = await chatJson([
      { role: "system", content: sys },
      { role: "user", content: "Generate the 3-5 best next actions for me right now." },
    ], { temperature: 0.4, max_tokens: 700 });
  } catch {
    return fallbackSuggestions(ctx);
  }
  let parsed: any = null;
  try {
    const m = raw.match(/\[[\s\S]*\]/);
    if (m) parsed = JSON.parse(m[0]);
  } catch {}
  if (!Array.isArray(parsed) || parsed.length === 0) return fallbackSuggestions(ctx);
  const out: AiSuggestion[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const kind = (["next_best_action", "prospect_lead", "task_proposal", "comm_draft"].includes(item.kind) ? item.kind : "next_best_action") as AiSuggestionKind;
    out.push({
      kind,
      contact_id: typeof item.contact_id === "string" && item.contact_id ? item.contact_id : undefined,
      title: String(item.title || "").slice(0, 120),
      body: String(item.body || "").slice(0, 400),
      action: String(item.action || "Open").slice(0, 40),
    });
    if (out.length >= 5) break;
  }
  return out.length > 0 ? out : fallbackSuggestions(ctx);
}

export function resolveContact(contactId: string | undefined | null): Attendee | null {
  if (!contactId) return null;
  return ATTENDEES.find(a => a.id === contactId) || null;
}
