import { describe, expect, it } from "vitest";
import { jobTechnical } from "./jobs";
import { postingTopics } from "./interview/flow";

const weights = { recon_enumeration: 2, web_attacks: 1, exploit_scripting: 3, privilege_escalation: 2, reporting: 2 };
const q = (id: string, kind: "technical" | "behavioral" | "role", skill?: string) => ({ id, kind, q: `question ${id}`, covers: ["a", "b", "c"], ...(skill ? { skill } : {}) });

describe("jobTechnical", () => {
  it("puts the posting's technical questions first, on their tagged skills, then fills from the top-weighted skills", () => {
    const r = jobTechnical({ weights, questions: [q("j0", "technical", "privilege_escalation"), q("j1", "behavioral"), q("j2", "technical", "exploit_scripting")] }, 4, () => 0);
    expect(r.custom.map((c) => [c.id, c.gap])).toEqual([["j0", "privilege_escalation"], ["j2", "exploit_scripting"]]);
    expect(r.gaps.slice(0, 2)).toEqual(["privilege_escalation", "exploit_scripting"]);
    expect(r.gaps).toHaveLength(4);
    expect(new Set(r.gaps).size).toBe(4);
    expect(r.gaps).not.toContain("web_attacks"); // lowest weight left out of a 4-question interview
  });

  it("keeps the posting's own skill name, so a reverse-engineering question isn't reported as a track skill", () => {
    const re = { ...q("re0", "technical", "web_attacks"), topic: "Binary reverse engineering" };
    const r = jobTechnical({ weights, questions: [re] }, 3, () => 0);
    expect(r.custom[0]).toMatchObject({ gap: "web_attacks", topic: "Binary reverse engineering" });
    expect(postingTopics(r.custom)).toEqual({ web_attacks: "Binary reverse engineering" });
    expect(postingTopics(undefined)).toEqual({});
  });

  it("asks the posting's easiest technical question first", () => {
    const hard = { ...q("h", "technical", "exploit_scripting"), level: 3 as const };
    const easy = { ...q("e", "technical", "reporting"), level: 1 as const };
    const r = jobTechnical({ weights, questions: [hard, easy] }, 3, () => 0);
    expect(r.custom.map((c) => [c.id, c.level])).toEqual([["e", 1], ["h", 3]]);
  });

  it("older analyses without skill tags still use their technical questions, on the most important skills", () => {
    const r = jobTechnical({ weights, questions: [q("old0", "technical"), q("old1", "technical"), q("old2", "role")] }, 4, () => 0);
    expect(r.custom.map((c) => c.id)).toEqual(["old0", "old1"]);
    expect(r.custom[0].gap).toBe("exploit_scripting"); // weight 3 first
  });
});
