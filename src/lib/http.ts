/**
 * Shared backend helpers: JSON responses, rate limiting, body parsing, client IP.
 */

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export function fail(error: string, status = 400, extra: Record<string, unknown> = {}) {
  return json({ error, ...extra }, status);
}

export function clientIp(req: Request): string {
  const h = req.headers;
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    h.get("cf-connecting-ip") ||
    "unknown"
  );
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T | null> {
  try {
    const b = await req.json();
    return b && typeof b === "object" && !Array.isArray(b) ? (b as T) : null;
  } catch {
    return null;
  }
}

// ---------- In-memory sliding-window rate limiter ----------
// Good enough for a single Node process; swap for Redis/Upstash in multi-instance deploys.
type Bucket = { hits: number[]; };
const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

export type RateLimitResult = { ok: boolean; remaining: number; retryAfterSec: number };

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  if (now - lastSweep > 60_000) {
    for (const [k, b] of buckets) {
      b.hits = b.hits.filter((t) => now - t < windowMs);
      if (b.hits.length === 0) buckets.delete(k);
    }
    lastSweep = now;
  }
  const b = buckets.get(key) ?? { hits: [] };
  b.hits = b.hits.filter((t) => now - t < windowMs);
  if (b.hits.length >= limit) {
    buckets.set(key, b);
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - b.hits[0])) / 1000));
    return { ok: false, remaining: 0, retryAfterSec };
  }
  b.hits.push(now);
  buckets.set(key, b);
  return { ok: true, remaining: limit - b.hits.length, retryAfterSec: 0 };
}

/** Returns a 429 Response when limited, otherwise null. */
export function enforceRateLimit(req: Request, scope: string, limit: number, windowMs: number): Response | null {
  const r = rateLimit(`${scope}:${clientIp(req)}`, limit, windowMs);
  if (r.ok) return null;
  return json(
    { error: `Too many requests — please wait ${r.retryAfterSec}s and try again.` },
    429,
    { "Retry-After": String(r.retryAfterSec) }
  );
}

export const isEmail = (v: unknown) => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
export const isIndianMobile = (v: unknown) => typeof v === "string" && /^[6-9]\d{9}$/.test(v.replace(/\D/g, ""));
export const isPinCode = (v: unknown) => typeof v === "string" && /^[1-9]\d{5}$/.test(v.trim());
