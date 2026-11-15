import { describe, expect, it } from "vitest";
import { combineDiagnoses, combineGrades, median, readinessFrom } from "./panel";
import type { Diagnosis } from "./schemas";

const d = (readiness: number, scores: Record<string, number>, primary: string, summary = `r${readiness}`): Diagnosis => ({
  review: [],
  pitch: { good: [], improve: [] },
  story: { good: [], improve: [] },
  study: [],
  primary_gap: primary,
  summary,
  strengths: [],
  gap_scores: Object.entries(scores).map(([gap, score]) => ({ gap, score, evidence: `${gap}:${score}` })),
  overall_readiness: readiness,
  readiness_why: "",
});

describe("panel", () => {
  it("median rounds and handles even counts", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([2, 3])).toBe(3);
    expect(median([])).toBe(0);
  });

  it("one outlier grader can't swing the result", () => {
    const out = combineDiagnoses([d(6, { logs: 2, net: 4 }, "logs"), d(7, { logs: 3, net: 4 }, "logs"), d(1, { logs: 1, net: 1 }, "net")]);
    expect(out.overall_readiness).toBe(6);
    expect(out.gap_scores).toEqual([
      { gap: "logs", score: 2, evidence: "logs:2" },
      { gap: "net", score: 4, evidence: "net:4" },
    ]);
    expect(out.primary_gap).toBe("logs");
    expect(out.summary).toBe("r6"); // words from the grader at the median
  });

  it("ties on the weakest score go to the most-voted primary gap", () => {
    const out = combineDiagnoses([d(5, { a: 2, b: 2 }, "b"), d(5, { a: 2, b: 2 }, "b"), d(5, { a: 2, b: 2 }, "a")]);
    expect(out.primary_gap).toBe("b");
  });

  it("the question review comes from the most complete grader, so no question goes missing", () => {
    const item = (q: number) => ({ q, question: `q${q}`, you: "", verdict: "partial" as const, points: [], tip: "" });
    const short = { ...d(6, { a: 3 }, "a"), review: [item(1)] }; // closest to the median, but covered 1 question
    const full = { ...d(4, { a: 3 }, "a"), review: [1, 2, 3, 4].map(item) };
    const out = combineDiagnoses([short, full, d(8, { a: 3 }, "a")]);
    expect(out.summary).toBe("r6"); // words still from the median grader
    expect(out.review.map((r) => r.q)).toEqual([1, 2, 3, 4]);
  });

  it("a single member passes through untouched", () => {
    const one = d(4, { a: 3 }, "a");
    expect(combineDiagnoses([one])).toBe(one);
  });

  it("readiness follows the answers, with the graders' judgment moving it at most one point", () => {
    expect(readinessFrom([3, 3], 4)).toBe(4); // all partial → 5, the graders' 4 stands (within one)
    expect(readinessFrom([2, 2, 3, 5], 8)).toBe(6); // average 3 → 5, a generous 8 is held to 6
    expect(readinessFrom([5, 5, 3, 5], 9)).toBe(9); // three strong basics and one partial
    expect(readinessFrom([5, 5, 5], 6)).toBe(9);
    expect(readinessFrom([1, 1], 5)).toBe(2);
    expect(readinessFrom([], 6)).toBe(6);
  });

  it("grades use the median score", () => {
    const g = (score: number) => ({ score, verdict: `v${score}`, got_right: [], missed: [], feedback: "" });
    expect(combineGrades([g(9), g(4), g(5)])).toMatchObject({ score: 5, verdict: "v5" });
  });
});
