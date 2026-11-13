import { expect, test } from "@playwright/test";
import { choose } from "./helpers";

/** Visual review of the interview room (lobby, live, ended) on desktop and phone. SHOTS=1 to run. */
test.skip(!process.env.SHOTS, "set SHOTS=1 to run");

test("interview room", async ({ browser }) => {
  test.setTimeout(180_000);
  for (const [name, viewport] of [["desk", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]] as const) {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    await page.goto("/start");
    await choose(page, /I'm a student/);
    await choose(page, /Software/);
    await page.getByRole("button", { name: "Let's go" }).click();
    await choose(page, /Third year/);
    await choose(page, /An internship/);
    await choose(page, /Within 2 weeks/);
    await choose(page, /A few/);
    await choose(page, /Twice a week/);
    await page.getByRole("button", { name: "Start interview" }).click();
    await expect(page.getByRole("button", { name: "I'm ready" })).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `.shots/${name}_iv_lobby.png` });
    await page.getByRole("button", { name: "I'm ready" }).click();
    await expect(page.getByLabel("Your answer")).toBeVisible();
    await page.getByLabel("Your answer").fill("I'd use a hash set so each lookup is constant time, then walk the list once.");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `.shots/${name}_iv_live.png` });
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByLabel("Your answer")).toBeVisible();
    await page.getByRole("button", { name: "Code" }).click();
    await page.getByLabel("Your answer").fill("def dedupe(xs):\n  seen = set()\n  return [x for x in xs if not (x in seen or seen.add(x))]");
    await page.screenshot({ path: `.shots/${name}_iv_code.png` });
    await page.getByRole("button", { name: "Send" }).click();
    const ended = page.getByText("That's the interview.");
    for (let i = 0; i < 6 && !(await ended.isVisible()); i++) {
      await expect(page.getByLabel("Your answer").or(ended)).toBeVisible();
      if (await ended.isVisible()) break;
      await page.getByLabel("Your answer").fill(`More detail, take ${i + 1}.`);
      await page.getByRole("button", { name: "Send" }).click();
      await expect(page.getByText(`More detail, take ${i + 1}.`)).toBeVisible();
    }
    await expect(ended).toBeVisible();
    await page.screenshot({ path: `.shots/${name}_iv_end.png` });
    await page.getByRole("button", { name: "See my results" }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `.shots/${name}_iv_analyzing.png` });
    await expect(page.getByRole("heading", { name: /Your #1 gap/ })).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `.shots/${name}_iv_report.png`, fullPage: true });
    await ctx.close();
  }
});
