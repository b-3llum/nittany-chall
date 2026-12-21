import { describe, expect, it } from "vitest";
import { TRACKS } from "@/lib/content/tracks";
import { END_MARKER, interviewerSystem, interviewerSystemV3, questionCount, stripMarker } from "./prompts";

async function collect(chunks: string[]) {
  let ended = false;
  async function* gen() {
    for (const c of chunks) yield c;
  }
  let out = "";
  for await (const piece of stripMarker(gen(), () => (ended = true))) out += piece;
  return { out, ended };
}

describe("stripMarker", () => {
  it("hides a marker split across chunks", async () => {
    expect(await collect(["Thanks for your time. [END_", "INTERVIEW]"])).toEqual({ out: "Thanks for your time. ", ended: true });
  });
  it("keeps normal brackets", async () => {
    expect(await collect(["Hello [there] ok"])).toEqual({ out: "Hello [there] ok", ended: false });
  });
  it("handles char-by-char streaming", async () => {
    expect(await collect([..."Bye " + END_MARKER])).toEqual({ out: "Bye ", ended: true });
  });
});

describe("tracks + prompts", () => {
  it("every enabled track validates and has an exercise per gap", () => {
    for (const t of TRACKS) {
      for (const gap of Object.keys(t.gaps)) expect(t.exercises.some((e) => e.gap === gap), `${t.id}/${gap}`).toBe(true);
    }
  });
  it("mini interviews ask 2 questions and personalize by experience", () => {
    const t = TRACKS[0];
    expect(questionCount(t, "mini")).toBe(2);
    expect(interviewerSystem(t, "mini", { experience: "never" })).toContain("first technical interview");
    expect(interviewerSystem(t, "full")).toContain(`Ask ${t.interview_questions} main questions`);
  });
});

describe("the interviewer is an AI, not a person with a work history", () => {
  const intro = { intro: true } as unknown as Parameters<typeof interviewerSystemV3>[1];
  for (const t of TRACKS) {
    it(`${t.id}: says it's an AI and claims no employer, years or career story`, () => {
      for (const s of [interviewerSystemV3(t, intro, { mini: true, total: 2 }), interviewerSystem(t, "mini")]) {
        expect(s).toContain("Gapcheck's AI interviewer");
        expect(s).toContain("You are an AI, not a real person");
        expect(s).not.toContain(t.interviewer.company);
        expect(s).not.toContain(t.interviewer.background);
        expect(s).not.toContain(`${t.interviewer.years} years`);
      }
    });
  }

  it("keeps acronyms in the track name it says out loud", () => {
    const it_ = TRACKS.find((t) => t.id === "it_support")!;
    const ai = TRACKS.find((t) => t.id === "ai_ml")!;
    expect(interviewerSystemV3(it_, intro, { mini: true, total: 2 })).toContain("interested in IST,");
    expect(interviewerSystemV3(ai, intro, { mini: true, total: 2 })).toContain("interested in AI & machine learning,");
  });

  it("introduces itself as an AI in the first message", () => {
    const t = TRACKS[0];
    expect(interviewerSystemV3(t, intro, { mini: true, total: 2 })).toContain("that you're Gapcheck's AI interviewer");
  });
});
