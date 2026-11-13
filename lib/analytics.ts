import { createHmac } from "node:crypto";

/**
 * Helpers for privacy-preserving visit analytics. Nothing here keeps a full IP address:
 * IPv4 keeps the first three octets (203.0.113.x), IPv6 the first three groups (2001:db8:85a3::).
 */
export function ipPrefix(raw: string | null | undefined): string | null {
  const ip = (raw ?? "").split(",")[0].trim().replace(/^::ffff:/, "");
  if (!ip) return null;
  const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/);
  if (v4) return `${v4[1]}.${v4[2]}.${v4[3]}.x`;
  if (ip.includes(":")) {
    const groups = ip.split(":").filter(Boolean).slice(0, 3);
    return groups.length ? `${groups.join(":")}::` : null;
  }
  return null;
}

const BOT = /bot|crawl|spider|slurp|preview|monitor|uptime|curl|wget|python-requests|httpclient|headless|lighthouse|facebookexternalhit|embedly|discord|slack|whatsapp|telegram/i;

/** Coarse device, browser and OS families from a user agent (never the full string). */
export function parseUA(ua: string | null | undefined) {
  const s = ua ?? "";
  const bot = !s || BOT.test(s);
  const device = /iPad|Tablet/i.test(s) ? "tablet" : /Mobi|iPhone|Android/i.test(s) ? "mobile" : "desktop";
  const browser = /Edg\//.test(s)
    ? "Edge"
    : /OPR\/|Opera/.test(s)
      ? "Opera"
      : /SamsungBrowser/.test(s)
        ? "Samsung"
        : /Firefox\//.test(s)
          ? "Firefox"
          : /Chrome\/|CriOS\//.test(s)
            ? "Chrome"
            : /Safari\//.test(s)
              ? "Safari"
              : "Other";
  const os = /Windows/.test(s) ? "Windows" : /iPhone|iPad|iOS/.test(s) ? "iOS" : /Mac OS X|Macintosh/.test(s) ? "macOS" : /Android/.test(s) ? "Android" : /CrOS/.test(s) ? "ChromeOS" : /Linux/.test(s) ? "Linux" : "Other";
  return { bot, device, browser, os };
}

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/**
 * A short, stable label for one browser ("V-7Q3K9M"), from a keyed hash of its anonymous cookie id.
 * It can't be reversed into the cookie, and it's the same label on every visit from that browser.
 */
export function visitorLabel(anonId: string | null | undefined, secret = process.env.ANALYTICS_SECRET ?? process.env.BETTER_AUTH_SECRET ?? "dev") {
  if (!anonId || anonId === "missing-anon") return null;
  const h = createHmac("sha256", secret).update(anonId).digest();
  let out = "";
  for (let i = 0; i < 6; i++) out += ALPHABET[h[i] % ALPHABET.length];
  return `V-${out}`;
}

/** The referring site's host, or null for internal navigation and missing referrers. */
export function referrerHost(ref: string | null | undefined, ownHost: string | null | undefined) {
  if (!ref) return null;
  try {
    const host = new URL(ref).hostname.replace(/^www\./, "");
    const own = (ownHost ?? "").split(":")[0].replace(/^www\./, "");
    return host && host !== own ? host.slice(0, 200) : null;
  } catch {
    return null;
  }
}

/** utm_source / utm_campaign from a path's query string (e.g. a flyer QR code), e.g. "flyer/fall-launch". */
export function utmOf(path: string) {
  const q = path.split("?")[1];
  if (!q) return null;
  const p = new URLSearchParams(q);
  const parts = [p.get("utm_source"), p.get("utm_campaign")].filter(Boolean);
  return parts.length ? parts.join("/").slice(0, 120) : null;
}

/** Browsers asking not to be tracked (Global Privacy Control or Do Not Track). */
export function optedOut(h: Headers) {
  return h.get("sec-gpc") === "1" || h.get("dnt") === "1";
}
