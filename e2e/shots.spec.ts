import { expect, test } from "@playwright/test";
import { choose, confirmEmail, doInterview, email, signUpViaForm } from "./helpers";

/** Visual review: builds a student with real activity, then screenshots every page (desktop + phone) into .shots/. */
test.skip(!process.env.SHOTS, "set SHOTS=1 to run");

test("screens", async ({ browser }) => {
  test.setTimeout(300_000);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto("/start");
  await choose(page, /I'm a student/);
  await choose(page, /SOC Analyst/);
  await page.getByRole("button", { name: "Let's go" }).click();
  await choose(page, /Third year/);
  await choose(page, /An internship/);
  await choose(page, /Within 2 weeks/);
  await choose(page, /A few/);
  await choose(page, /Twice a week/);
  await page.getByRole("button", { name: "Start interview" }).click();
  await doInterview(page, ["I would check the login logs for the source IP and time.", "Honestly I'm not sure how to detect that."]);
  await page.getByRole("button", { name: "Save my report" }).first().click();
  const me = email("alex");
  await signUpViaForm(page, "Alex Rivera", me, /Save my report/);
  await confirmEmail(page, me);
  await page.getByRole("button", { name: "Yes, remind me" }).click();
  await expect(page).toHaveURL(/\/home$/);

  // a full interview + an exercise so charts have points
  await page.getByRole("button", { name: "Start interview" }).click();
  await doInterview(page, ["Answer one with some detail.", "Answer two.", "Answer three.", "Answer four."]);
  await page.getByRole("button", { name: "Start exercise" }).first().click();
  await page.getByLabel("Your answer").fill("This is a brute-force over RDP; 4625 failures then 4624 success, 4720 new account added to admins. Isolate, disable, block, escalate.");
  await page.getByRole("button", { name: "Submit answer" }).click();
  await expect(page.getByText("What you missed")).toBeVisible();

  await page.goto("/planner");
  await page.getByRole("button", { name: "Plan my week" }).click();
  await expect(page.getByRole("button", { name: /Drill|Hands-on|Full mock/ }).first()).toBeVisible();

  const pages = ["/home", "/interviews", "/practice", "/skills", "/skills/cybersecurity/log_analysis", "/planner", "/mentors", "/messages", "/settings"];
  for (const p of pages) {
    await page.goto(p);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `.shots/desk${p.replaceAll("/", "_")}.png`, fullPage: true });
  }
  // the account menu (settings, become a mentor, theme, sign out) folded into the user row
  await page.goto("/home");
  await page.getByRole("button", { name: /Alex Rivera/ }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: ".shots/desk_account-menu.png" });
  const reportLink = page.locator('a[href^="/report/"]').first();
  await page.goto("/interviews");
  await reportLink.click();
  await expect(page.getByRole("heading", { name: /Your #1 gap/ })).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: ".shots/desk_report.png", fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  for (const p of ["/home", "/planner", "/practice"]) {
    await page.goto(p);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `.shots/phone${p.replaceAll("/", "_")}.png`, fullPage: false });
  }
  await ctx.close();
});
