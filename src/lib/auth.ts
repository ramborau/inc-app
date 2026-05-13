import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { db, type User } from "./db";

const RAW_SECRET = process.env.AUTH_SECRET;
if (process.env.NODE_ENV === "production" && (!RAW_SECRET || RAW_SECRET.length < 16)) {
  throw new Error("AUTH_SECRET env var is required in production (>=16 chars).");
}
const SECRET = new TextEncoder().encode(RAW_SECRET || "inc-attendees-dev-secret-change-me");
const COOKIE = "inc_auth";

export async function hash(password: string) { return bcrypt.hash(password, 10); }
export async function verify(password: string, h: string) { return bcrypt.compare(password, h); }

export async function signSession(user: User) {
  return await new SignJWT({ uid: user.id, email: user.email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(SECRET);
}

export async function readSession(): Promise<User | null> {
  const c = await cookies();
  const token = c.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return await db.users.findById(payload.uid as string);
  } catch {
    return null;
  }
}

export async function setAuthCookie(token: string) {
  const c = await cookies();
  c.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearAuthCookie() {
  const c = await cookies();
  c.delete(COOKIE);
}
