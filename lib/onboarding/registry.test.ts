import { describe, expect, it } from "vitest";
import { applyAnswer, buildQueue, nextStep, previousStep, progress, QUICK_QUESTION_COUNT, REGISTRY, stepToShow, type Answers } from "./registry";

const anon = { signedIn: false };
const signed = { signedIn: true };
const ids = (a: Answers, c = anon) => buildQueue(a, c).map((s) => s.id);

describe("onboarding registry", () => {
  it("starts with role", () => {
    expect(nextStep({}, anon).id).toBe("role");
  });

  it("student path puts the interview before sign-up", () => {
    const q = ids({ role: "student" });
    expect(q.indexOf("mini")).toBeLessThan(q.indexOf("save"));
    expect(q).not.toContain("mentor_profile");
  });

  it("the quick-question promise matches the real count", () => {
    const quick = REGISTRY.filter((s) => s.isQuickQuestion && s.eligible({ role: "student" }, anon));
    expect(quick).toHaveLength(QUICK_QUESTION_COUNT);
  });

  it("walks a student through in order", () => {
    let a: Answers = {};
    const order: string[] = [];
    const answers: Record<string, unknown> = {
      role: "student", track: "cybersecurity", intro: true, year: "third", goal: "internship",
      timeline: "two_weeks", experience: "some", pledge: 2, mini: "sess_1",
    };
    for (let i = 0; i < 20; i++) {
      const s = nextStep(a, anon);
      order.push(s.id);
      if (s.id === "save") break;
      if (s.id === "ready") { a = applyAnswer(a, "mini", answers.mini); continue; }
      if (s.id === "mini") { a = { ...a, miniReportSeen: true }; continue; }
      a = applyAnswer(a, s.id, answers[s.id]);
    }
    expect(order).toEqual([
      "role", "track", "intro", "year", "goal", "timeline", "experience", "pledge", "ready", "mini", "save",
    ]);
  });

  it("is deterministic and idempotent", () => {
    const a: Answers = { role: "student", trackId: "cybersecurity", year: "first" };
    expect(nextStep(a, anon).id).toBe(nextStep({ ...a }, anon).id);
  });

  it("changing role clears student answers", () => {
    const a = applyAnswer({ role: "student", trackId: "cybersecurity", year: "first", goal: "internship" }, "role", "mentor");
    expect(a.trackId).toBeUndefined();
    expect(a.year).toBeUndefined();
    expect(nextStep(a, anon).id).toBe("mentor_account");
  });

  it("re-selecting the same answer keeps dependents", () => {
    const a = applyAnswer({ role: "student", trackId: "cybersecurity", miniSessionId: "x" }, "track", "cybersecurity");
    expect(a.miniSessionId).toBe("x");
  });

  it("changing track invalidates the mini interview", () => {
    const a = applyAnswer({ role: "student", trackId: "cybersecurity", miniSessionId: "x" }, "track", "software_engineering");
    expect(a.miniSessionId).toBeUndefined();
  });

  it("reminders only for signed-in students who pledged", () => {
    expect(ids({ role: "student", pledge: 2 }, signed)).toContain("reminders");
    expect(ids({ role: "student", pledge: 0 }, signed)).not.toContain("reminders");
    expect(ids({ role: "student", pledge: 2 }, anon)).not.toContain("reminders");
  });

  it("signed-in users skip the auth gate", () => {
    expect(ids({ role: "student" }, signed)).not.toContain("save");
    expect(ids({ role: "mentor" }, signed)).not.toContain("mentor_account");
  });

  it("mentor and faculty paths end in conduct then done", () => {
    const m: Answers = { role: "mentor", mentorProfileDone: true, mentorExpertiseDone: true, mentorAvailabilityDone: true };
    expect(nextStep(m, signed).id).toBe("conduct");
    expect(nextStep({ ...m, conductAccepted: true }, signed).id).toBe("done");
    expect(nextStep({ role: "faculty", facultyProfileDone: true, conductAccepted: true }, signed).id).toBe("done");
  });

  it("progress moves forward and back never lands on an info step", () => {
    const a: Answers = { role: "student", trackId: "cybersecurity", year: "first" };
    expect(progress(a, anon)).toBeGreaterThan(progress({ role: "student" }, anon));
    expect(previousStep(a, anon, "year")?.id).toBe("track");
    expect(previousStep(a, anon, "role")).toBeNull();
  });

  it("back from the track question reopens the role question", () => {
    const a: Answers = { role: "student" };
    expect(nextStep(a, anon).id).toBe("track");
    expect(previousStep(a, anon, "track")?.id).toBe("role");
    expect(stepToShow(a, anon, [], "role").id).toBe("role");
  });

  it("every back button lands on a step /start will actually show", () => {
    const states: [Answers, typeof anon][] = [
      [{ role: "student" }, anon],
      [{ role: "student", trackId: "cybersecurity", introSeen: true, year: "third", goal: "internship", timeline: "semester", experience: "some" }, anon],
      [{ role: "mentor" }, anon],
      [{ role: "mentor", mentorProfileDone: true, mentorExpertiseDone: true }, signed],
      [{ role: "mentor", mentorProfileDone: true, mentorExpertiseDone: true, mentorAvailabilityDone: true }, signed],
      [{ role: "faculty", facultyProfileDone: true }, signed],
    ];
    for (const [a, c] of states) {
      const here = nextStep(a, c);
      const prev = previousStep(a, c, here.id);
      if (here.back) expect(prev, `back from ${here.id}`).not.toBeNull();
      if (prev) expect(stepToShow(a, c, [], prev.id).id, `back from ${here.id}`).toBe(prev.id);
    }
  });

  it("?step= never jumps ahead or reopens the interview or sign-up", () => {
    const a: Answers = { role: "student", trackId: "cybersecurity" };
    expect(stepToShow(a, anon, [], "pledge").id).toBe("intro");
    expect(stepToShow(a, anon, [], "nope").id).toBe("intro");
    const done: Answers = { role: "student", trackId: "cybersecurity", introSeen: true, year: "third", goal: "internship", timeline: "semester", experience: "some", pledge: 1, miniSessionId: "s", miniReportSeen: true };
    expect(stepToShow(done, anon, [], "mini").id).toBe("save");
    expect(stepToShow(done, anon, [], "ready").id).toBe("save");
    expect(stepToShow(done, anon, [], "year").id).toBe("year");
  });
});
