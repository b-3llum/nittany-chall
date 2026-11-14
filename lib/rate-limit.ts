/** In-memory sliding-window limiter (single server). Protects paid APIs from abuse. */
const hits = new Map<string, number[]>();
/** Hard cap on tracked keys, so a flood of distinct keys can't grow memory or slow every request. */
const MAX_KEYS = 50_000;

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.delete(key); // re-insert, so Map order is least recently used first
  hits.set(key, recent);
  if (hits.size > MAX_KEYS) {
    // drop the least recently used tenth in one pass (amortized, never a scan per request)
    let n = Math.ceil(MAX_KEYS / 10);
    for (const k of hits.keys()) {
      if (n-- <= 0) break;
      hits.delete(k);
    }
  }
  return true;
}

const HOUR = 60 * 60 * 1000;
/** End-to-end runs (mock AI, never production) create many sessions from one IP: the per-feature limits stay out of the way. */
const TESTING = () => process.env.AI_MOCK === "1" && process.env.NODE_ENV !== "production";

/**
 * Caller's IP as seen by the reverse proxy. Caddy overwrites X-Forwarded-For with the real peer address, so the first
 * entry can't be spoofed through it. (If Cloudflare proxying is ever turned on, Caddy needs trusted_proxies for it.)
 */
export async function clientIp(): Promise<string> {
  const { headers } = await import("next/headers");
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/**
 * Per-person limit plus a looser per-IP backstop (clearing cookies makes a new anonymous id, but not a new IP).
 * The IP cap is generous because a campus network or dorm shares one address. Only pass a signed-in user's id as
 * `who`: an anonymous id is a cookie the client picks, so it can't be a limit key (use `limitViewer`).
 */
export async function limit(kind: string, who: string, perPerson: number, perIp: number, windowMs = HOUR) {
  if (TESTING()) return true;
  const ip = await clientIp();
  return rateLimit(`${kind}:${who}`, perPerson, windowMs) && rateLimit(`${kind}:ip:${ip}`, perIp, windowMs);
}

/** Signed-in users: per user + per IP. Anonymous visitors: per IP only, with a tighter cap. */
export async function limitViewer(
  kind: string,
  viewer: { user: { id: string } | null },
  caps: { user: number; ip: number; anonIp: number },
  windowMs = HOUR,
) {
  if (TESTING()) return true;
  if (viewer.user) return limit(kind, viewer.user.id, caps.user, caps.ip, windowMs);
  return rateLimit(`${kind}:anon:${await clientIp()}`, caps.anonIp, windowMs);
}
