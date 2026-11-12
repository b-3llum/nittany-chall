import { describe, expect, it } from "vitest";
import { renderEmail } from "./email-template";

describe("renderEmail", () => {
  const out = renderEmail({
    preheader: "Preview text",
    heading: "Confirm your email",
    body: ["Hi Sam,", "Line one\nline two"],
    quote: { label: "Message", text: `<script>alert("x")</script> & "quotes"` },
    cta: { label: "Confirm", url: "https://app.example/verify?token=a&b=1" },
    footnote: ["Small print"],
  });

  it("escapes user-provided text (no HTML injection from student messages)", () => {
    expect(out.html).not.toContain("<script>");
    expect(out.html).toContain("&lt;script&gt;");
    expect(out.html).toContain("&amp; &quot;quotes&quot;");
  });

  it("includes the button link (escaped) and a plain-text fallback with the URL", () => {
    expect(out.html).toContain('href="https://app.example/verify?token=a&amp;b=1"');
    expect(out.text).toContain("Confirm: https://app.example/verify?token=a&b=1");
    expect(out.text).toContain("Line one\nline two");
  });

  it("has a hidden preheader and the heading", () => {
    expect(out.html).toContain("Preview text");
    expect(out.html).toContain("<h1");
  });
});
