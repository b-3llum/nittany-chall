import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {}, schema: { interviewTurns: {}, interviewSessions: {}, questionReviews: {} } }));

const { applyEdits } = await import("./interview/factcheck");
const { aggregate, suspicion } = await import("./critic");

const report = () => ({
  review: [{ q: 1, question: "q1", you: "You named event 4625.", verdict: "partial" as const, points: [], tip: "" }],
  pitch: { good: ["Clear about your major", "Mentioned a home lab"], improve: [] },
  story: { good: [], improve: [] },
  study: [],
  primary_gap: "logs",
  summary: "You knew the event IDs cold.",
  strengths: ["Precise with event IDs", "Calm"],
  gap_scores: [{ gap: "logs", score: 3, evidence: "4625 means failed logon" }],
  overall_readiness: 6,
  readiness_why: "why",
});

describe("fact-check patches", () => {
  it("rewrites unsupported text and removes invented list items, never touching scores", () => {
    const { d, changed } = applyEdits(report(), [
      { field: "summary", text: "You named one event ID but weren't sure of the others.", reason: "" },
      { field: "strength", index: 0, text: "", reason: "never named event IDs precisely" },
      { field: "pitch_good", index: 1, text: "", reason: "no home lab mentioned" },
      { field: "you", q: 1, text: "You mentioned failed logons.", reason: "" },
      { field: "evidence", gap: "logs", text: "failed logons", reason: "" },
    ]);
    expect(changed).toBe(5);
    expect(d.summary).toMatch(/weren't sure/);
    expect(d.strengths).toEqual(["Calm"]);
    expect(d.pitch.good).toEqual(["Clear about your major"]);
    expect(d.review[0].you).toBe("You mentioned failed logons.");
    expect(d.overall_readiness).toBe(6);
    expect(d.gap_scores[0].score).toBe(3);
  });
  it("applies at most six patches", () => {
    const many = Array.from({ length: 10 }, () => ({ field: "summary" as const, text: "x", reason: "" }));
    expect(applyEdits(report(), many).changed).toBe(6);
  });
  it("ignores patches that point nowhere", () => {
    const { d, changed } = applyEdits(report(), [
      { field: "you", q: 9, text: "x", reason: "" },
      { field: "strength", index: 7, text: "", reason: "" },
      { field: "evidence", gap: "nope", text: "x", reason: "" },
      { field: "summary", text: "   ", reason: "" },
    ]);
    expect(changed).toBe(0);
    expect(d).toEqual(report());
  });
});

describe("question critic aggregation", () => {
  const opens = (s: string, q: number, qid: string) => ({ sessionId: s, idx: q * 2, speaker: "interviewer", meta: { opens: true, stage: "technical" as const, q, qid } });
  const note = (s: string, q: number, score: number, missed: string[]) => ({ sessionId: s, idx: q * 2 + 1, speaker: "candidate", meta: { note: { q, verdict: "partial", hit: [], missed, score, evidence: `ans ${s}` } } });
  it("joins notes to bank questions across sessions, skipping posting/resume questions", () => {
    const turns = [
      opens("a", 1, "log-1"), note("a", 1, 2, ["logon type"]),
      opens("b", 1, "log-1"), note("b", 1, 4, ["logon type", "scope"]),
      opens("b", 2, "job-x-0"), note("b", 2, 1, ["anything"]),
    ];
    const [s, ...rest] = aggregate(turns as never, { a: "cybersecurity", b: "cybersecurity" });
    expect(rest).toHaveLength(0);
    expect(s).toMatchObject({ id: "log-1", trackId: "cybersecurity", asked: 2, avg: 3 });
    expect(s.missed[0]).toEqual({ point: "logon type", rate: 1 });
    expect(suspicion(s)).toBe(4);
  });
});
