import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Cookie-based login for the Super Admin.
 *
 * The cookie never contains the password — it holds a SHA-256 token derived from
 * the password plus a server-side secret, so a leaked cookie can't reveal it and
 * changing ADMIN_PASSWORD invalidates every existing session.
 */
export const ADMIN_COOKIE = "gw_admin_v1";

const SECRET = process.env.COOKIE_SECRET;
const PASSWORD = process.env.ADMIN_PASSWORD;
const configured = () => Boolean(SECRET && SECRET.length >= 32 && PASSWORD && PASSWORD.length >= 12);

export const usingDemoPassword = () => false;
export const adminLoginEnabled = () => process.env.NODE_ENV === "production" || process.env.ADMIN_LOGIN !== "0";

export async function adminAllowed(): Promise<boolean> {
  return !adminLoginEnabled() || isAdminAuthenticated();
}

function token(): string {
  return createHash("sha256").update(`${SECRET}|${PASSWORD}|v2`).digest("hex");
}

export function passwordMatches(input: unknown): boolean {
  if (!configured() || typeof input !== "string" || input.length === 0 || input.length > 200) return false;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(PASSWORD!).digest();
  return timingSafeEqual(a, b);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  if (!configured()) return false;
  try {
    const store = await cookies();
    const value = store.get(ADMIN_COOKIE)?.value;
    if (!value) return false;
    const expected = Buffer.from(token());
    const actual = Buffer.from(value);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function createAdminSession(): Promise<void> {
  const store = await cookies();
  store.set(ADMIN_COOKIE, token(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearAdminSession(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}
