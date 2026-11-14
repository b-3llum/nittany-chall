import { lt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getViewer } from "@/lib/identity";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ipPrefix, optedOut, parseUA, referrerHost, utmOf, visitorLabel } from "@/lib/analytics";

const RETAIN_DAYS = 90;

/**
 * Records one page view for the admin analytics (sent by <VisitBeacon /> on each navigation).
 * Stores only the pathname (never the query string, which can hold reset tokens), a truncated IP,
 * coarse device/browser/OS, the referring site and campaign tag. Bots are skipped; GPC/DNT browsers
 * are counted without IP or label.
 */
export async function POST(req: Request) {
  try {
    const h = req.headers;
    const ua = parseUA(h.get("user-agent"));
    if (ua.bot) return new Response(null, { status: 204 });

    const body = (await req.json().catch(() => ({}))) as { path?: unknown; ref?: unknown };
    const full = typeof body.path === "string" && body.path.startsWith("/") ? body.path.slice(0, 600) : null;
    if (!full) return new Response(null, { status: 204 });
    const path = full.split("?")[0].split("#")[0].slice(0, 300);
    if (path.startsWith("/api/") || path.startsWith("/_next")) return new Response(null, { status: 204 });

    // the real peer address from Caddy (cf-connecting-ip would be client-supplied: no Cloudflare proxy in front)
    const ip = await clientIp();
    if (!rateLimit(`visit:${ip}`, 600, 3600_000)) return new Response(null, { status: 204 });
    const viewer = await getViewer();
    const private_ = optedOut(h);
    const country = h.get("cf-ipcountry");

    await db.insert(schema.visits).values({
      visitor: private_ ? null : visitorLabel(viewer.anonId),
      anonId: private_ ? null : viewer.anonId,
      userId: viewer.user?.id ?? null,
      path,
      referrer: referrerHost(typeof body.ref === "string" ? body.ref : null, h.get("host")),
      utm: utmOf(full),
      ipPrefix: private_ ? null : ipPrefix(ip),
      country: country && /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null,
      device: ua.device,
      browser: ua.browser,
      os: ua.os,
    });

    // retention: occasionally drop rows older than 90 days
    if (Math.random() < 0.02) await db.delete(schema.visits).where(lt(schema.visits.createdAt, new Date(Date.now() - RETAIN_DAYS * 86400000)));
  } catch (e) {
    console.error("[visit] failed", e);
  }
  return new Response(null, { status: 204 });
}
