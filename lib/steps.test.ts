import { describe, expect, it } from "vitest";
import { splitSteps } from "./steps";

describe("splitSteps", () => {
  it("splits inline 1) 2) 3) questions", () => {
    expect(splitSteps("1) What attack is this? 2) Was it successful? Point to specific evidence. 3) What do you do now?")).toEqual([
      "What attack is this?",
      "Was it successful? Point to specific evidence.",
      "What do you do now?",
    ]);
  });
  it("handles 1. numbering and line breaks", () => {
    expect(splitSteps("1. Find it.\n2. Fix it.")).toEqual(["Find it.", "Fix it."]);
    expect(splitSteps("- one\n- two")).toEqual(["one", "two"]);
  });
  it("leaves plain text and inner numbers alone", () => {
    expect(splitSteps("Explain why port 443 and TLS 1.3 matter.")).toEqual(["Explain why port 443 and TLS 1.3 matter."]);
    expect(splitSteps("Rewrite it to run in O(n) time. 2) not a list start")).toHaveLength(1);
  });
});
