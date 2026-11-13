import { expect, test } from "@playwright/test";
import { choose } from "./helpers";

/**
 * Real-AI timing check (not part of the normal suite): LATENCY=1 npx playwright test e2e/latency.spec.ts
 * Prints how long the interviewer takes to start replying after each answer, and how long the report takes.
 */
test.skip(!process.env.LATENCY, "set LATENCY=1 to run against the real AI");
test.setTimeout(300_000);

test("interviewer reply latency (typed answers, real AI)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Start a mock interview" }).click();
  await choose(page, /I'm a student/);
  await choose(page, /Cybersecurity/);
  await page.getByRole("button", { name: "Let's go" }).click();
  await choose(page, /Third year/);
  await choose(page, /An internship/);
  await choose(page, /Within 2 weeks/);
  await choose(page, /A few/);
  await choose(page, /Twice a week/);
  await page.getByRole("button", { name: "Start interview" }).click();

  const bubbles = page.locator("li[data-role='interviewer']");
  const spoke = async (n: number) => (await bubbles.count()) > n && ((await bubbles.nth(n).innerText()).trim().length > 0);
  const timings: number[] = [];
  let t0 = Date.now();
  await page.getByRole("button", { name: /I'm ready/ }).click();
  const answers = [
    "I'd pull the authentication logs for that account, check the source IP and geolocation, look for failed attempts right before the success, and if it looks malicious disable the account and escalate.",
    "Honestly I'm not completely sure, but I think I would start with the logs and compare against a baseline.",
    "I would isolate the host first, preserve evidence, then check what processes and connections it had.",
  ];
  for (let i = 0; ; i++) {
    const before = await bubbles.count();
    // first words of the next interviewer message (or the end of the interview)
    await expect.poll(async () => (await spoke(before)) || (await page.getByText("That's the interview.").isVisible()), { timeout: 60_000, intervals: [50] }).toBe(true);
    timings.push(Date.now() - t0);
    const box = page.getByLabel("Your answer");
    const ended = page.getByText("That's the interview.");
    await expect(box.or(ended)).toBeVisible({ timeout: 60_000 });
    if (await ended.isVisible()) break;
    await box.fill(answers[i % answers.length]);
    t0 = Date.now();
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText(answers[i % answers.length]).first()).toBeVisible();
  }
  const r0 = Date.now();
  await page.getByRole("button", { name: "See my results" }).click();
  await expect(page.getByRole("heading", { name: /Your #1 gap/ })).toBeVisible({ timeout: 120_000 });
  console.log(`[latency] reply starts (ms): ${timings.join(", ")} · report: ${Date.now() - r0}ms`);
});
