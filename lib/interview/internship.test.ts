import { describe, expect, it } from "vitest";
import { BANK, pickPlan, poolFor } from "@/lib/content/questions";
import { TRACKS } from "@/lib/content/tracks";
import { flowState, nextBrief, type FlowPlan } from "./flow";

const plan = (internship: boolean, gaps: string[]): FlowPlan => ({ mini: false, gaps, background: [], level: internship ? 1 : 3, seen: [], internship });
const opened = (qid: string, gap: string, level: number, q: number) => [
  { speaker: "interviewer" as const, meta: { stage: "warmup" as const, opens: true } },
  { speaker: "candidate" as const, meta: null },
  { speaker: "interviewer" as const, meta: { stage: "technical" as const, opens: true, qid, gap, level, q } },
  { speaker: "candidate" as const, meta: null },
];

describe("internship screens", () => {
  it("every skill of every track has plain-English basics, and they never leak into other interviews", () => {
    for (const t of TRACKS)
      for (const gap of Object.keys(t.gaps)) {
        const qs = BANK[t.id][gap];
        const basics = poolFor(qs, true);
        expect(basics.length, `${t.id}/${gap}`).toBeGreaterThanOrEqual(6);
        expect(basics.every((q) => q.basic && q.level === 1 && !q.artifact)).toBe(true);
        expect(poolFor(qs, false).some((q) => q.basic)).toBe(false);
      }
  });

  it("asks only basics, and never climbs in difficulty after a strong answer", () => {
    const t = TRACKS[0];
    const gaps = Object.keys(t.gaps).slice(0, 3);
    const first = BANK[t.id][gaps[0]].find((q) => q.basic)!;
    const brief = nextBrief(flowState(opened(first.id, gaps[0], 1, 1)), plan(true, gaps), t.id, 5);
    if (brief.intro || brief.next.kind !== "technical") throw new Error("expected a technical question");
    expect(brief.next.candidates[0].q.basic).toBe(true);
    expect(brief.next.candidates[0].q.level).toBe(1);
  });

  it("standard interviews still adapt upward and skip basics", () => {
    const t = TRACKS[0];
    const gaps = Object.keys(t.gaps).slice(0, 3);
    const first = BANK[t.id][gaps[0]].find((q) => q.level === 2 && !q.basic)!;
    const brief = nextBrief(flowState(opened(first.id, gaps[0], 2, 1)), plan(false, gaps), t.id, 5);
    if (brief.intro || brief.next.kind !== "technical") throw new Error("expected a technical question");
    expect(brief.next.candidates[0].q.basic).toBeFalsy();
    expect(brief.next.candidates[0].q.level).toBe(3);
  });

  it("an internship plan picks basics on distinct skills", () => {
    const p = pickPlan("finance", { n: 4, level: 1, internship: true });
    expect(new Set(p.map((q) => q.gap)).size).toBe(4);
    expect(p.every((q) => q.basic)).toBe(true);
  });
});
