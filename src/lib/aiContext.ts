// Builds a USER PROFILE block to prepend to every AI system prompt.
// Pulls the logged-in user via readSession() so every Gemini call is personalised
// (name, role, business). Safe to call when there is no session — returns "".
import { readSession } from "./auth";
import { getUserMeta } from "./userMeta";
import { getUserProfile } from "./userProfiles";

export async function userContextBlock(): Promise<string> {
  try {
    const u = await readSession();
    if (!u) return "";
    const meta = getUserMeta(u.id);
    const profile = getUserProfile(u.id);
    const name = `${u.first_name || ""} ${u.last_name || ""}`.trim() || profile.name;
    const lines: string[] = ["USER PROFILE:"];
    if (name) lines.push(`- Name: ${name}`);
    if (profile.role) lines.push(`- Role: ${profile.role}`);
    if (profile.business) lines.push(`- Business: ${profile.business}`);
    if (profile.tagline) lines.push(`- Tagline: ${profile.tagline}`);
    if (profile.usp) lines.push(`- USP: ${profile.usp}`);
    if (profile.target_customer) lines.push(`- Target customer: ${profile.target_customer}`);
    if (profile.pricing_range) lines.push(`- Pricing range: ${profile.pricing_range}`);
    if (profile.services?.length) lines.push(`- Services: ${profile.services.join("; ")}`);
    if (profile.recent_wins?.length) lines.push(`- Recent wins: ${profile.recent_wins.join(" | ")}`);
    if (profile.referral_recipe) lines.push(`- Referral recipe: ${profile.referral_recipe}`);
    if (u.email) lines.push(`- Email: ${u.email}`);
    if (meta.state || meta.region) lines.push(`- State / Region: ${meta.state || ""} / ${meta.region || ""}`);
    if (u.about_business) lines.push(`- About business: ${u.about_business}`);
    return lines.filter(Boolean).join("\n");
  } catch {
    return "";
  }
}
