import { NextResponse } from "next/server";
import { clearAuthCookie } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(req: Request) {
  await clearAuthCookie();
  const url = new URL(req.url);
  // 303 forces the follow-up request to be a GET (avoids 405 against /login page).
  return NextResponse.redirect(new URL("/login", url.origin), { status: 303 });
}

export const GET = handle;
export const POST = handle;
