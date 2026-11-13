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
      else if ("question" in p) out.push(p.question);
      else out.push("id" in p.tag ? `${p.tag.kind}:${p.tag.id}` : p.tag.kind);
    }
    return { text, qs: out, ended };
  }
  it("extracts v3 tags (warm-up, hint, ids, close) even when split", async () => {
    expect(await run(["Hi! [[", "W]] Tell me", " about you."])).toEqual({ text: "Hi! Tell me about you.", qs: ["W"], ended: false });
    expect(await run(["[[HI", "NT]] Think about ", "[[Q:net-", "12]] DNS."])).toEqual({ text: "Think about DNS.", qs: ["HINT", "Q:net-12"], ended: false });
    expect(await run([..."Ok. [[R:beh-project]] Tell me. [[CLOSE]] Questions?"])).toEqual({ text: "Ok. Tell me. Questions?", qs: ["R:beh-project", "CLOSE"], ended: false });
  });
  it("never speaks a malformed or unknown [[...]] mark", async () => {
    expect(await run(["Okay. [[R:Right, 4625 and ", "4624 are the ones.]] Next: [[Q:siem-3]] what's a false positive?"])).toEqual({ text: "Okay. Next: what's a false positive?", qs: ["X", "Q:siem-3"], ended: false });
  });
  it("extracts question tags split across chunks", async () => {
    expect(await run(["Good. [", "[Q", "2]", "] Next one?"])).toEqual({ text: "Good. Next one?", qs: [2], ended: false });
  });
  it("handles char-by-char tags and the end marker", async () => {
    expect(await run([..."Hi. [[Q1]] Go. Thanks. [END_INTERVIEW]"])).toEqual({ text: "Hi. Go. Thanks. ", qs: [1], ended: true });
  });
});

describe("question bank shape", () => {
  it("ids are unique across tracks, and every skill has easy basics and stretch questions", async () => {
    const { BANK } = await import("./questions");
    const ids = new Set<string>();
    for (const [track, gaps] of Object.entries(BANK))
      for (const [gap, qs] of Object.entries(gaps)) {
        for (const q of qs) {
          expect(ids.has(q.id), `duplicate ${q.id}`).toBe(false);
          ids.add(q.id);
          expect(q.covers.length, q.id).toBeGreaterThanOrEqual(3);
        }
        expect(qs.filter((q) => q.level === 1).length, `${track}/${gap} basics`).toBeGreaterThanOrEqual(3);
        expect(qs.filter((q) => q.level === 3).length, `${track}/${gap} stretch`).toBeGreaterThanOrEqual(2);
        expect(qs.length, `${track}/${gap}`).toBeGreaterThanOrEqual(12);
      }
  });
  it("behavioral questions have ids and points", async () => {
    const { BEHAVIORAL } = await import("@/lib/interview/flow");
    expect(new Set(BEHAVIORAL.map((b) => b.id)).size).toBe(BEHAVIORAL.length);
    for (const b of BEHAVIORAL) expect(b.covers.length).toBeGreaterThanOrEqual(3);
  });
});