// In-memory token-bucket rate limiter.
//
// Lives in a per-instance Map. On Vercel each warm function instance gets its own
// bucket, so this is a coarse safety net (rough order-of-magnitude, not exact)
// to stop a runaway client from hammering AI / outbound endpoints. For strict
// global limits we'd swap this for Upstash Ratelimit, but this is good enough
// to keep our OpenRouter and Resend bills sane.

import { headers } from "next/headers";
import { NextResponse } from "next/server";

type Bucket = { count: number; reset: number };
const STORE = new Map<string, Bucket>();
const MAX_KEYS = 5000;

export type RateLimitOpts = {
  /** Logical bucket name (e.g. "ai:scan", "email:send"). */
  scope: string;
  /** Max requests per window. */
  limit: number;
  /** Window length in seconds. */
  windowSec: number;
};

export type RateLimitVerdict =
  | { ok: true; remaining: number; reset: number }
  | { ok: false; retryAfter: number; reset: number; res: NextResponse };

async function clientKey(scope: string, userId?: string | null): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "ip:unknown";
  // User-scoped where we have one (more forgiving since shared IPs in office NAT etc.).
  return `${scope}:${userId || ""}:${ip}`;
}

function gc(now: number) {
  if (STORE.size <= MAX_KEYS) return;
  for (const [k, b] of STORE) {
    if (b.reset < now) STORE.delete(k);
    if (STORE.size <= MAX_KEYS * 0.8) break;
  }
}

export async function checkRateLimit(opts: RateLimitOpts, userId?: string | null): Promise<RateLimitVerdict> {
  const key = await clientKey(opts.scope, userId);
  const now = Date.now();
  gc(now);
  const winMs = opts.windowSec * 1000;
  const b = STORE.get(key);
  if (!b || b.reset < now) {
    STORE.set(key, { count: 1, reset: now + winMs });
    return { ok: true, remaining: opts.limit - 1, reset: now + winMs };
  }
  b.count += 1;
  if (b.count > opts.limit) {
    const retryAfter = Math.max(1, Math.ceil((b.reset - now) / 1000));
    return {
      ok: false,
      retryAfter,
      reset: b.reset,
      res: NextResponse.json(
        { ok: false, error: "Too many requests. Please slow down and try again shortly.", code: "RATE_LIMITED", retryAfter },
        { status: 429, headers: { "Retry-After": String(retryAfter) } }
      ),
    };
  }
  return { ok: true, remaining: opts.limit - b.count, reset: b.reset };
}
