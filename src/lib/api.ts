// Shared helpers for route handlers: auth, body parsing, Zod validation,
// same-origin enforcement (CSRF defense), and a uniform error envelope.
import { NextResponse } from "next/server";
import type { ZodSchema } from "zod";
import { headers } from "next/headers";
import { readSession } from "./auth";
import type { User } from "./db";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; res: NextResponse };

export function apiError(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...(extra || {}) }, { status });
}

/** Require an authenticated session. Returns the user or a 401 response. */
export async function requireAuth(): Promise<ApiResult<User>> {
  const u = await readSession();
  if (!u) return { ok: false, res: apiError("Unauthorized", 401) };
  return { ok: true, data: u };
}

/**
 * Same-origin check for state-changing requests. Compares the request Origin/Referer
 * to the request host. Native Capacitor clients send Origin "capacitor://localhost"
 * or "http://localhost" — accept those too. Returns null if OK, or a 403 response.
 */
export async function assertSameOrigin(req: Request): Promise<NextResponse | null> {
  const h = await headers();
  const host = h.get("host") || "";
  if (!host) return apiError("Forbidden", 403);
  const origin = h.get("origin") || h.get("referer") || "";
  if (!origin) {
    // Some native webviews omit Origin/Referer. Accept missing if user-agent looks like Capacitor.
    const ua = h.get("user-agent") || "";
    if (/capacitor|botpe-inc|android/i.test(ua)) return null;
    return apiError("Forbidden", 403);
  }
  try {
    const o = new URL(origin);
    if (o.host === host) return null;
    if (o.protocol === "capacitor:" || o.hostname === "localhost") return null;
  } catch {
    return apiError("Forbidden", 403);
  }
  return apiError("Forbidden", 403);
}

/** Parse a JSON body and validate it against a Zod schema. */
export async function parseBody<T>(req: Request, schema: ZodSchema<T>): Promise<ApiResult<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, res: apiError("Invalid JSON body", 400) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const path = first?.path?.join(".") || "body";
    return { ok: false, res: apiError(`Invalid ${path}: ${first?.message || "validation failed"}`, 400) };
  }
  return { ok: true, data: parsed.data };
}

/** Wrap a handler with try/catch + 500 envelope. */
export function withErrors(handler: (req: Request, ctx?: unknown) => Promise<NextResponse>) {
  return async (req: Request, ctx?: unknown) => {
    try {
      return await handler(req, ctx);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Internal error";
      console.error("[api]", req.method, new URL(req.url).pathname, msg);
      return apiError("Internal error", 500);
    }
  };
}
