import type { UserProfile } from "./userProfiles";

type GreetingAttendee = {
  name?: string;
  company?: string;
  profession?: string;
  chapter_name?: string;
};

export type GreetingSource = "scan" | "bni" | "inc" | "meeting" | "card" | "search";

let _sender: UserProfile | null = null;

export function setWAGreetingSender(p: UserProfile | null) {
  _sender = p;
}

export function getWAGreetingSender(): UserProfile | null {
  return _sender;
}

function firstName(name?: string) {
  return (name || "").trim().split(/\s+/)[0] || "there";
}

function whatTheyDo(a: GreetingAttendee) {
  if (a.company && a.profession) return `${a.company} (${a.profession})`;
  return a.company || a.profession || "";
}

// Opener varies by where the contact was picked up. INC is the BotPe member's
// networking sub-group inside BNI India; both names show up explicitly so the
// recipient instantly knows the warm-channel source.
function opener(a: GreetingAttendee, source?: GreetingSource) {
  const first = firstName(a.name);
  const chapter = a.chapter_name ? ` (${a.chapter_name})` : "";
  switch (source) {
    case "scan":
      return `Hi ${first}, great connecting at INC today. Saving your card now.`;
    case "bni":
      return `Hi ${first}, found you on BNI${chapter} and wanted to reach out.`;
    case "meeting":
      return `Hi ${first}, great chatting at INC just now.`;
    case "search":
      return `Hi ${first}, came across your profile in the INC + BNI directory.`;
    case "inc":
      return `Hi ${first}, fellow INC member here. Hope you're doing well.`;
    case "card":
    default:
      return `Hi ${first}, hope you're doing well.`;
  }
}

// BotPe-flavored sender intro lists the full Communication Automation stack.
// Falls back to the generic profile tagline for non-BotPe seed users.
function senderIntro(s: UserProfile): string {
  const me = firstName(s.name);
  if ((s.business || "").toLowerCase() === "botpe") {
    return (
      `Quick context: I'm ${me} from BotPe. We run end-to-end ` +
      `Communication Automation for businesses: WhatsApp API, Instagram DMs, ` +
      `RCS, Email, Voice Agents and custom AI apps, all on one stack.`
    );
  }
  const tag = s.tagline ? `. ${s.tagline}` : "";
  return `Quick context: I'm ${me} from ${s.business}${tag}.`;
}

// One thoughtful WhatsApp opener, sender-aware when AppShell hydrates it.
// Stays short enough to be polite but specific enough to feel personal,
// ties the conversation back to the INC/BNI shared context.
export function defaultWAGreeting(a: GreetingAttendee, source?: GreetingSource): string {
  const lines: string[] = [];
  lines.push(opener(a, source));

  const what = whatTheyDo(a);
  if (what) {
    lines.push(`Was curious about your work at ${what} and would love to hear more.`);
  }

  const s = _sender;
  if (s?.business) {
    lines.push(senderIntro(s));
    // Power-Team / partnership hook works for any BNI member, not just BotPe.
    lines.push(
      `INC + BNI is where we map most of our Power-Team partners. ` +
      `Open to a quick 10-min call this week to see if there's a fit?`,
    );
  } else {
    lines.push(`Open to a quick 10-min call this week to see if there's a way we can help each other?`);
  }

  return lines.join("\n\n");
}
