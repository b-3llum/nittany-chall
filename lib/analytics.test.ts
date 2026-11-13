import { describe, expect, it } from "vitest";
import { ipPrefix, optedOut, parseUA, referrerHost, utmOf, visitorLabel } from "./analytics";

describe("analytics helpers", () => {
  it("never keeps a full IP address", () => {
    expect(ipPrefix("203.0.113.57")).toBe("203.0.113.x");
    expect(ipPrefix("198.51.100.7, 10.0.0.1")).toBe("198.51.100.x"); // first hop of X-Forwarded-For
    expect(ipPrefix("::ffff:192.0.2.9")).toBe("192.0.2.x");
    expect(ipPrefix("2001:db8:85a3:8d3:1319:8a2e:370:7348")).toBe("2001:db8:85a3::");
    expect(ipPrefix("")).toBeNull();
    expect(ipPrefix("garbage")).toBeNull();
  });

  it("reduces a user agent to coarse families and spots bots", () => {
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
    expect(parseUA(iphone)).toEqual({ bot: false, device: "mobile", browser: "Safari", os: "iOS" });
    const win = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0";
    expect(parseUA(win)).toMatchObject({ device: "desktop", browser: "Edge", os: "Windows" });
    expect(parseUA("Googlebot/2.1 (+http://www.google.com/bot.html)").bot).toBe(true);
    expect(parseUA("").bot).toBe(true);
  });

  it("labels a browser stably without revealing its cookie", () => {
    const a = visitorLabel("anon-123", "s");
    expect(a).toMatch(/^V-[2-9A-HJKMNP-Z]{6}$/);
    expect(visitorLabel("anon-123", "s")).toBe(a);
    expect(visitorLabel("anon-456", "s")).not.toBe(a);
    expect(visitorLabel("missing-anon", "s")).toBeNull();
  });

  it("keeps only external referrers and campaign tags", () => {
    expect(referrerHost("https://www.linkedin.com/feed/", "app.opencoms.org")).toBe("linkedin.com");
    expect(referrerHost("https://app.opencoms.org/home", "app.opencoms.org")).toBeNull();
    expect(utmOf("/?utm_source=flyer&utm_campaign=fall")).toBe("flyer/fall");
    expect(utmOf("/start")).toBeNull();
  });

  it("honors Global Privacy Control and Do Not Track", () => {
    expect(optedOut(new Headers({ "sec-gpc": "1" }))).toBe(true);
    expect(optedOut(new Headers({ dnt: "1" }))).toBe(true);
    expect(optedOut(new Headers())).toBe(false);
  });
});
