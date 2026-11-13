import { test } from "@playwright/test";

/** Read-only screenshots of the LIVE public pages (no sign-up, no forms). SHOTS=1 to run. */
test.skip(!process.env.SHOTS, "set SHOTS=1 to run");

const BASE = process.env.PUBLIC_BASE ?? "https://app.opencoms.org";

test("public pages", async ({ browser }) => {
  test.setTimeout(120_000);
  for (const [name, viewport] of [["desk", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]] as const) {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    for (const p of ["/", "/sign-in", "/mentors/join", "/privacy", "/terms"]) {
      const res = await page.goto(BASE + p, { waitUntil: "networkidle" });
      console.log(name, p, res?.status(), page.url());
      await page.waitForTimeout(400);
      await page.screenshot({ path: `.shots/pub_${name}${p.replaceAll("/", "_") || "_home"}.png`, fullPage: true });
    }
    await ctx.close();
  }
});
