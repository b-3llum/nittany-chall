import { describe, expect, it } from "vitest";
import { deliveryStats, fillerCount, wordCount } from "./delivery";

describe("delivery", () => {
  it("counts words and fillers", () => {
    expect(wordCount("I'd check the 4625 events first.")).toBe(6);
    expect(fillerCount("Um, so basically, uh, you know, I'd isolate it. Umm.")).toBe(5);
    expect(fillerCount("I like this umbrella")).toBe(0);
  });
  it("computes pace only from timed voice answers", () => {
    const d = deliveryStats([
      { words: 150, fillers: 3, ms: 60_000, voice: true },
      { words: 40, fillers: 0, voice: false },
    ])!;
    expect(d.wpm).toBe(150);
    expect(d.fillersPerMin).toBe(3);
    expect(d.avgWords).toBe(95);
    expect(d.shortest).toBe(40);
  });
  it("gives a tip for short answers and handles no voice", () => {
    const d = deliveryStats([{ words: 10, fillers: 0, voice: false }])!;
    expect(d.wpm).toBeNull();
    expect(d.tips.join(" ")).toMatch(/short/);
    expect(deliveryStats([])).toBeNull();
  });
});
