import { afterEach, describe, expect, it, vi } from "vitest";
import { safeFirstName, safeName } from "./safe-name";
import { rateLimit } from "./rate-limit";
import { spend } from "./budget";

describe("safeName (names in emails and public cards)", () => {
  it("keeps real names, short", () => {
    expect(safeName("Moussa Toure")).toBe("Moussa Toure");
    expect(safeName("  Ana   María  de la Cruz ")).toBe("Ana María de");
    expect(safeFirstName("Jordan Lee")).toBe("Jordan");
  });
  it("drops link-like or sentence names used for phishing", () => {
    expect(safeName("URGENT Gapcheck Security: verify at https://evil.example/login now")).toBe("a Penn State student");
    expect(safeName("www.evil.tld/claim")).toBe("a Penn State student");
    expect(safeName("claim at prize.xyz")).toBe("a Penn State student");
    expect(safeFirstName("www.example.test/claim-your-prize")).toBe("there");
  });
  it("handles empty input", () => {
    expect(safeName("", "")).toBe("");
    expect(safeFirstName(undefined)).toBe("there");
  });
});

describe("rateLimit", () => {
  it("blocks after max hits in the window", () => {
    const k = `t:${Math.random()}`;
    expect([1, 2, 3].map(() => rateLimit(k, 2, 60_000))).toEqual([true, true, false]);
  });
  it("stays bounded under a flood of distinct keys", () => {
    for (let i = 0; i < 60_000; i++) rateLimit(`flood:${i}`, 5, 3_600_000);
    expect(rateLimit("after-flood", 1, 60_000)).toBe(true); // still answers, map was trimmed
  });
});

describe("daily budget", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("stops at the ceiling and honors the kill switch", () => {
    vi.stubEnv("TTS_DAILY_CHARS", "1000");
    expect(spend("tts", 600)).toBe(true);
    expect(spend("tts", 600)).toBe(false); // would go over: nothing recorded
    expect(spend("tts", 400)).toBe(true);
    vi.stubEnv("AI_DISABLED", "1");
    expect(spend("ai")).toBe(false);
  });
});
