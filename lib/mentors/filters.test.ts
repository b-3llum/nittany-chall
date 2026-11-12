import { describe, expect, it } from "vitest";
import { parseFilters, searchMentors, toSearchParams, type MentorCandidate } from "./filters";

const now = new Date("2026-12-01T00:00:00Z");
const old = new Date("2026-01-01T00:00:00Z");

const mk = (p: Partial<MentorCandidate> & { userId: string }): MentorCandidate => ({
  name: p.userId,
  title: "Analyst",
  company: "Acme",
  kind: "alum",
  psuProgram: null,
  gradYear: null,
  linkedinUrl: null,
  bio: null,
  expertise: [{ trackId: "cybersecurity", gapKey: "log_analysis" }],
  monthlyCap: 2,
  loadThisMonth: 0,
  responseMinutesAvg: null,
  ratingSum: 0,
  ratingCount: 0,
  approvedAt: old,
  ...p,
});

describe("filters URL round-trip", () => {
  it("parses and serializes", () => {
    const f = parseFilters({ track: "cybersecurity", gap: "log_analysis,active_directory", kind: "alum,bogus", available: "true" });
    expect(f).toEqual({ track: "cybersecurity", gaps: ["log_analysis", "active_directory"], kinds: ["alum"], company: undefined, available: true });
    expect(toSearchParams(f)).toBe("?track=cybersecurity&gap=log_analysis%2Cactive_directory&kind=alum&available=true");
  });
});

describe("searchMentors", () => {
  const ad = { trackId: "cybersecurity", gapKey: "active_directory" };
  const logs = { trackId: "cybersecurity", gapKey: "log_analysis" };

  it("gaps are AND-ed", () => {
    const all = [mk({ userId: "a", expertise: [logs] }), mk({ userId: "b", expertise: [logs, ad] })];
    const { results } = searchMentors(all, parseFilters({ gap: "log_analysis,active_directory" }), undefined, now);
    expect(results.map((r) => r.userId)).toEqual(["b"]);
  });

  it("ranks gap match first, then sinks full mentors", () => {
    const all = [
      mk({ userId: "full", expertise: [ad], loadThisMonth: 2, monthlyCap: 2 }),
      mk({ userId: "nomatch", expertise: [logs] }),
      mk({ userId: "match", expertise: [ad] }),
    ];
    const { results } = searchMentors(all, parseFilters({ track: "cybersecurity" }), "active_directory", now);
    expect(results.map((r) => r.userId)).toEqual(["match", "nomatch", "full"]);
    expect(results.at(-1)?.full).toBe(true);
  });

  it("shrinks ratings so one 5-star doesn't beat many 4.8s", () => {
    const all = [
      mk({ userId: "lucky", ratingSum: 5, ratingCount: 1 }),
      mk({ userId: "proven", ratingSum: 4.8 * 40, ratingCount: 40 }),
    ];
    const { results } = searchMentors(all, parseFilters({}), "log_analysis", now);
    expect(results[0].userId).toBe("proven");
  });

  it("never dead-ends: relaxes and labels close matches", () => {
    const all = [mk({ userId: "a", company: "Acme" })];
    const r = searchMentors(all, parseFilters({ company: "Nowhere Inc" }), undefined, now);
    expect(r.relaxed).toBe(true);
    expect(r.results[0].closeMatch).toBe(true);
  });

  it("available=true hides mentors at their cap", () => {
    const all = [mk({ userId: "a", loadThisMonth: 2, monthlyCap: 2 }), mk({ userId: "b" })];
    expect(searchMentors(all, parseFilters({ available: "true" }), undefined, now).results.map((r) => r.userId)).toEqual(["b"]);
  });
});
