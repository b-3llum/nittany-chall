import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { choose, confirmEmail, doInterview, email, signUpViaForm } from "./helpers";

/** Seeds a fresh local test student with the demo script and screenshots the main pages. SHOTS=1 to run. */
test.skip(!process.env.SHOTS, "set SHOTS=1 to run");

test("demo account", async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto("/start");
  await choose(page, /I'm a student/);
  await choose(page, /Cybersecurity/);
  await page.getByRole("button", { name: "Let's go" }).click();
  await choose(page, /Third year/);
  await choose(page, /An internship/);
  await choose(page, /Within 2 weeks/);
  await choose(page, /A few/);
  await choose(page, /Twice a week/);
  await page.getByRole("button", { name: "Start interview" }).click();
  await doInterview(page, ["I'd check the logon events.", "Not sure."]);
  await page.getByRole("button", { name: "Save my report" }).first().click();
  const me = email("demo");
  await signUpViaForm(page, "Jordan Lee", me, /Save my report/);
  await confirmEmail(page, me);
  await page.getByRole("button", { name: "Yes, remind me" }).click();
  await expect(page).toHaveURL(/\/home$/);

  writeFileSync(".shots/demo.sql", execFileSync("node", ["scripts/seed-demo.mjs", me]));
  execFileSync("node", ["scripts/apply-sql.mjs", ".shots/demo.sql"]);

  for (const p of ["/home", "/interviews", "/skills", "/planner", "/practice"]) {
    await page.goto(p);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `.shots/demo${p.replaceAll("/", "_")}.png`, fullPage: true });
  }
  await page.goto("/interviews");
  await page.locator('a[href^="/report/demo-5"]').first().click();
  await expect(page.getByRole("heading", { name: /Your #1 gap/ })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: ".shots/demo_report.png", fullPage: true });
  await ctx.close();
});
