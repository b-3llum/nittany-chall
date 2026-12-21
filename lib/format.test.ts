import { describe, expect, it } from "vitest";
import { isScored, midSentence, readinessBand } from "./format";

describe("midSentence", () => {
  it("keeps acronyms and names, lowers ordinary words", () => {
    expect(midSentence("SIEM Triage & Detection Logic")).toBe("SIEM triage & detection logic");
    expect(midSentence("MITRE ATT&CK & Threat Frameworks")).toBe("MITRE ATT&CK & threat frameworks");
    expect(midSentence("Windows Log Analysis")).toBe("Windows log analysis");
    expect(midSentence("Experiments & A/B Testing")).toBe("experiments & A/B testing");
    expect(midSentence("Python for ML (NumPy, pandas)")).toBe("Python for ML (NumPy, pandas)");
    expect(midSentence("Scripting & Automation (PowerShell)")).toBe("scripting & automation (PowerShell)");
    expect(midSentence("CI/CD & Git")).toBe("CI/CD & Git");
    expect(midSentence("Process Improvement (Lean & Six Sigma)")).toBe("process improvement (Lean & Six Sigma)");
  });
});

describe("scoring rule", () => {
  it("only full interviews get a number", () => {
    expect(isScored("full")).toBe(true);
    expect(isScored("mini")).toBe(false);
  });
  it("bands", () => {
    expect(readinessBand(8)).toBe("Strong start");
    expect(readinessBand(5)).toBe("Solid basics");
    expect(readinessBand(3)).toBe("Getting there");
    expect(readinessBand(1)).toBe("Just starting");
  });
});
