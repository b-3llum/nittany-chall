import { describe, expect, it } from "vitest";
import { BANK } from "@/lib/content/questions";
import type { TurnMeta } from "@/lib/db/schema";
import { BEHAVIORAL, candidatesFor, defaultOpening, flowState, looksLikeNext, nextBrief, nextLevel, resolveOpening, type FlowPlan } from "./flow";

const TRACK = "cybersecurity";
const gaps = Object.keys(BANK[TRACK]).slice(0, 3);
const plan = (over: Partial<FlowPlan> = {}): FlowPlan => ({ mini: false, gaps, background: [BEHAVIORAL[0]], level: 2, seen: [], ...over });
const iv = (meta: TurnMeta | null) => ({ speaker: "interviewer" as const, meta });
const me = () => ({ speaker: "candidate" as const, meta: null });
const tech = (qid: string, level: number) => iv({ stage: "technical", opens: true, qid, gap: "", level });

describe("interview flow v3", () => {
  it("job interviews ask the posting's own technical question on its skill before any bank question", () => {
    const own = { id: "job-x-0", gap: gaps[0], level: 2 as const, q: "Walk me through reverse engineering an unknown firmware binary in Ghidra.", covers: ["architecture", "entry point", "strings", "notes"] };
    const p = plan({ background: [], custom: [own] });
    const b = nextBrief(flowState([iv({ stage: "warmup", opens: true }), me()]), p, TRACK);
    if (b.intro || b.next.kind !== "technical") throw new Error("expected a technical next step");
    expect(b.next.candidates[0].q.id).toBe("job-x-0");
    // once asked, its text and key points are known to the brief (for follow-ups and grading)
    const asked = nextBrief(flowState([iv({ stage: "warmup", opens: true }), me(), tech("job-x-0", 2), me()]), p, TRACK);
    if (asked.intro) throw new Error("expected a brief");
    expect(asked.current?.q).toBe(own.q);
    expect(asked.current?.covers).toEqual(own.covers);
    // the next skill (no posting question) falls back to the bank
    if (asked.next.kind !== "technical") throw new Error("expected technical");
    expect(asked.next.candidates[0].q.id.startsWith("job-")).toBe(false);
  });

  it("starts with the intro (which asks the warm-up)", () => {
    expect(nextBrief(flowState([]), plan(), TRACK)).toEqual({ intro: true });
  });

  it("after the warm-up: one follow-up allowed, then the background question", () => {
    const b = nextBrief(flowState([iv({ stage: "warmup", opens: true }), me()]), plan(), TRACK);
    expect(b.intro).toBe(false);
    if (b.intro) return;
    expect(b.current?.stage).toBe("warmup");
    expect(b.followupsLeft).toBe(1);
    expect(b.next).toEqual({ kind: "background", q: BEHAVIORAL[0] });
  });

  it("mini interviews skip the warm-up follow-up and the background, and ease in with one basic question", () => {
    const b = nextBrief(flowState([iv({ stage: "warmup", opens: true }), me()]), plan({ mini: true, background: [] }), TRACK);
    if (b.intro) throw new Error("expected a brief");
    expect(b.followupsLeft).toBe(0);
    expect(b.next.kind).toBe("technical");
    if (b.next.kind !== "technical") return;
    expect(b.next.candidates).toHaveLength(1);
    expect(b.next.candidates[0].q.level).toBe(1);
    expect(b.next.number).toBe(1);
  });

  it("offers easier / same / harder after the first technical question and moves with the score", () => {
    const first = BANK[TRACK][gaps[0]][0];
    const turns = [iv({ stage: "warmup", opens: true }), me(), tech(first.id, 1), me()];
    const b = nextBrief(flowState(turns), plan({ background: [] }), TRACK, 5);
    if (b.intro || b.next.kind !== "technical") throw new Error("expected a technical next");
    expect(b.next.gap).toBe(gaps[1]);
    expect(b.next.candidates.map((c) => c.q.level)).toEqual([1, 2, 3].filter((l) => b.next.kind === "technical" && b.next.candidates.some((c) => c.q.level === l)));
    expect(b.next.candidates.every((c) => c.q.gap === gaps[1])).toBe(true);
    expect(nextLevel(1, 5)).toBe(2);
    expect(nextLevel(2, 1)).toBe(1);
    expect(nextLevel(3, 5)).toBe(3);
    expect(nextLevel(2)).toBe(2);
  });

  it("counts follow-ups and hints on the current question", () => {
    const q = BANK[TRACK][gaps[0]][0];
    const turns = [iv({ stage: "warmup", opens: true }), me(), tech(q.id, 1), me(), iv({ hint: true }), me()];
    const b = nextBrief(flowState(turns), plan({ background: [] }), TRACK);
    if (b.intro) throw new Error("expected a brief");
    expect(b.current?.q).toBe(q.q);
    expect(b.current?.covers).toEqual(q.covers);
    expect(b.followupsLeft).toBe(1);
    expect(b.hintsLeft).toBe(1);
  });

  it("closes after the last technical question (full), ends after the close", () => {
    const qs = gaps.map((g) => BANK[TRACK][g][0]);
    const turns = [iv({ stage: "warmup", opens: true }), me(), ...qs.flatMap((q) => [tech(q.id, 2), me()])];
    const b = nextBrief(flowState(turns), plan({ background: [] }), TRACK);
    if (b.intro) throw new Error("expected a brief");
    expect(b.next).toEqual({ kind: "close" });
    const closed = nextBrief(flowState([...turns, iv({ stage: "close", opens: true }), me()]), plan({ background: [] }), TRACK);
    if (closed.intro) throw new Error("expected a brief");
    expect(closed.next).toEqual({ kind: "end" });
    const mini = nextBrief(flowState(turns), plan({ mini: true, background: [] }), TRACK);
    if (mini.intro) throw new Error("expected a brief");
    expect(mini.next).toEqual({ kind: "end" });
  });

  it("avoids questions the person has seen before", () => {
    const pool = BANK[TRACK][gaps[0]];
    const seen = new Set(pool.filter((q) => q.level === 1).slice(0, 1).map((q) => q.id));
    const [c] = candidatesFor(TRACK, gaps[0], 2, seen, true);
    expect(seen.has(c.q.id)).toBe(pool.filter((q) => q.level === 1).length === 1);
  });

  it("[[NEXT]] moves to the planned item; unexpected tags are ignored; STAY stays", () => {
    const b = nextBrief(flowState([iv({ stage: "warmup", opens: true }), me()]), plan(), TRACK);
    expect(resolveOpening(b, { kind: "NEXT" }, TRACK)).toEqual({ stage: "background", q: BEHAVIORAL[0] });
    expect(resolveOpening(b, { kind: "W" }, TRACK)).toBeNull();
    expect(resolveOpening(b, { kind: "CLOSE" }, TRACK)).toBeNull();
    expect(resolveOpening(b, { kind: "STAY" }, TRACK)).toBeNull();
    expect(resolveOpening({ intro: true }, { kind: "NEXT" }, TRACK)).toEqual({ stage: "warmup" });
  });

  it("with no marker: moves on when it must, or when the reply clearly asked the next question", () => {
    const b = nextBrief(flowState([iv({ stage: "warmup", opens: true }), me()]), plan(), TRACK);
    if (b.intro) throw new Error("expected a brief");
    expect(defaultOpening(b, "That's cool. What got you into that?")).toBeNull(); // a follow-up
    expect(looksLikeNext(`Nice. ${BEHAVIORAL[0].q}`, b)).toBe(true);
    expect(defaultOpening(b, `Nice. ${BEHAVIORAL[0].q}`)).toEqual({ stage: "background", q: BEHAVIORAL[0] });
    expect(defaultOpening({ ...b, followupsLeft: 0 }, "anything")).toEqual({ stage: "background", q: BEHAVIORAL[0] });
  });
});