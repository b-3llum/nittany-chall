import { describe, expect, it } from "vitest";
import { TRACKS } from "@/lib/content/tracks";
import { END_MARKER, interviewerSystem, questionCount, stripMarker } from "./prompts";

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
