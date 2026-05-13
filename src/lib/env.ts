// Validates required environment variables at module load.
// Imported indirectly by db.ts → seed.ts so it runs once on first DB use.
const isProd = process.env.NODE_ENV === "production";

const RAW_AUTH = process.env.AUTH_SECRET;
if (isProd && (!RAW_AUTH || RAW_AUTH.length < 16)) {
  throw new Error("[env] AUTH_SECRET is required in production (>=16 chars).");
}
if (!isProd && !RAW_AUTH) {
  console.warn("[env] AUTH_SECRET not set — using dev default. Tokens will not survive a server restart in any other environment.");
}

if (!process.env.OPENROUTER_API_KEY) {
  console.warn("[env] OPENROUTER_API_KEY not set — AI features will use deterministic fallbacks.");
}

export const env = {
  isProd,
  authSecret: RAW_AUTH || "inc-attendees-dev-secret-change-me",
  openRouterKey: (process.env.OPENROUTER_API_KEY || "").trim(),
  openRouterModel: (process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash").trim(),
};
