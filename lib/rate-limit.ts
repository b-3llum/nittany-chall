/** In-memory sliding-window limiter (single server). Protects paid APIs from abuse. */
const hits = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return true;
}

const HOUR = 60 * 60 * 1000;

/** Caller's IP as seen by the reverse proxy (Caddy sets X-Forwarded-For). */
export async function clientIp(): Promise<string> {
  const { headers } = await import("next/headers");
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/**
 * Per-person limit plus a looser per-IP backstop (clearing cookies makes a new anonymous id, but not a new IP).
 * The IP cap is generous because a campus network or dorm shares one address.
 */
export async function limit(kind: string, who: string, perPerson: number, perIp: number, windowMs = HOUR) {
  const ip = await clientIp();
  return rateLimit(`${kind}:${who}`, perPerson, windowMs) && rateLimit(`${kind}:ip:${ip}`, perIp, windowMs);
}
