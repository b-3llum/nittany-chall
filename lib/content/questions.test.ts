import { describe, expect, it } from "vitest";
import { TRACKS } from "./tracks";
import { BANK, pickPlan } from "./questions";
import { parseInterviewer } from "@/lib/interview/prompts";

const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

describe("question bank", () => {
  it("covers every skill of every track with unique ids", () => {
    const ids = new Set<string>();
    for (const t of TRACKS) {
      for (const gap of Object.keys(t.gaps)) {
        const qs = BANK[t.id]?.[gap] ?? [];
        expect(qs.length, `${t.id}/${gap}`).toBeGreaterThanOrEqual(6);
        for (const q of qs) {
          expect(ids.has(q.id), q.id).toBe(false);
          ids.add(q.id);
        }
      }
    }
  });
  it("plans distinct skills, honours focus, avoids seen questions and includes an on-screen one", () => {
    const t = TRACKS[0];
    const plan = pickPlan(t.id, { n: 4, level: 2, focus: "log_analysis", seen: ["log-1", "log-2"] }, seeded(7));
    expect(plan).toHaveLength(4);
    expect(new Set(plan.map((q) => q.gap)).size).toBe(4);
    expect(plan[0].gap).toBe("log_analysis");
    expect(["log-1", "log-2"]).not.toContain(plan[0].id);
    expect(plan.some((q) => q.artifact)).toBe(true);
  });
});

describe("parseInterviewer", () => {
  async function run(chunks: string[]) {
    let ended = false;
    const out: unknown[] = [];
    async function* g() {
      for (const c of chunks) yield c;
    }
    let text = "";
    for await (const p of parseInterviewer(g(), () => (ended = true))) {
      if ("text" in p) text += p.text;
      else out.push(p.question);
    }
    return { text, qs: out, ended };
  }
  it("extracts question tags split across chunks", async () => {
    expect(await run(["Good. [", "[Q", "2]", "] Next one?"])).toEqual({ text: "Good. Next one?", qs: [2], ended: false });
  });
  it("handles char-by-char tags and the end marker", async () => {
    expect(await run([..."Hi. [[Q1]] Go. Thanks. [END_INTERVIEW]"])).toEqual({ text: "Hi. Go. Thanks. ", qs: [1], ended: true });
  });
});
