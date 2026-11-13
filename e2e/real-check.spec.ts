import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";
import { expect, test, type Page } from "@playwright/test";
import { choose, confirmEmail, email, signUpViaForm } from "./helpers";

/**
 * Real-AI end-to-end check of job interviews and the new tracks: DEMO=1 npx playwright test e2e/real-check.spec.ts
 * Needs .shots/jhu-posting.txt (a real posting). Writes .shots/real-check.json with what was asked and the scores.
 * A Gemini-played candidate answers each question like a capable but imperfect intern applicant.
 */
test.skip(!process.env.DEMO, "set DEMO=1");
test.setTimeout(20 * 60_000);

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? "" });
const CANDIDATE =
  "You are Riley, a 3rd-year Penn State Computer Engineering student. You've done picoCTF and a few HackTheBox easy boxes, " +
  "wrote a small Python port scanner, took a computer organization class (x86 basics, stack frames) and played with Ghidra on crackmes. " +
  "Answer the interviewer's actual question in 2-4 spoken sentences. Be solid on basics, honest and a bit vague on advanced details. No markdown.";

async function answerUntilEnd(page: Page, log: string[]) {
  // full interviews open on a lobby (length, difficulty) first
  const ready = page.getByRole("button", { name: "I'm ready" });
  await expect(ready.or(page.getByLabel("Your answer"))).toBeVisible({ timeout: 30_000 });
  if (await ready.isVisible()) {
    log.push(`LOBBY: ${(await page.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 600)}`);
    await ready.click();
  }
  const box = page.getByLabel("Your answer");
  const ended = page.getByText("That's the interview.");
  for (let i = 0; i < 14; i++) {
    await expect(box.or(ended)).toBeVisible({ timeout: 120_000 });
    if (await ended.isVisible()) break;
    await expect(box).toBeEditable({ timeout: 120_000 });
    const said = (await page.locator("li[data-role='interviewer']").allInnerTexts()).at(-1)?.replace(/\s+/g, " ") ?? "";
    log.push(`INTERVIEWER: ${said}`);
    const r = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: `The interviewer just said:\n"${said}"\n\nReply as Riley.`,
      config: { temperature: 0.8, thinkingConfig: { thinkingLevel: "MINIMAL" as never }, systemInstruction: CANDIDATE },
    });
    const text = (r.text ?? "Sorry, could you repeat that?").replace(/\s+/g, " ").trim().slice(0, 700);
    log.push(`RILEY: ${text}`);
    await box.fill(text);
    await page.getByRole("button", { name: "Send" }).click();
  }
  await page.getByRole("button", { name: "See my results" }).click();
  await expect(page.getByRole("heading", { name: /Your #1 gap/ })).toBeVisible({ timeout: 180_000 });
}

async function reportFacts(page: Page) {
  await page.getByRole("heading", { name: "Question by question" }).click();
  return {
    url: page.url(),
    gap: (await page.getByRole("heading", { level: 1 }).innerText()).trim(),
    readiness: (await page.getByText(/^\d+\/10$/).first().innerText()).trim(),
    summary: (await page.locator("section", { has: page.getByRole("heading", { name: "Summary" }) }).first().innerText()).slice(0, 900),
    review: (await page.locator("details", { has: page.getByRole("heading", { name: "Question by question" }) }).innerText()).slice(0, 4000),
  };
}

test("real AI: JHU reverse-engineering job interview, then a Security Engineer interview", async ({ browser }) => {
  mkdirSync(".shots", { recursive: true });
  const posting = readFileSync(".shots/jhu-posting.txt", "utf8");
  const out: Record<string, unknown> = {};
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();

  // account first (direct sign-up), then pick a track
  await page.goto("/sign-up");
  const me = email("realcheck");
  await signUpViaForm(page, "Riley Tester", me, /Create account/);
  await confirmEmail(page, me);
  await choose(page, /I'm a student/);
  await choose(page, /Offensive Security/);
  await page.getByRole("button", { name: "Let's go" }).click();
  await choose(page, /Third year/);
  await choose(page, /An internship/);
  await choose(page, /Within 2 weeks/);
  await choose(page, /A few/);
  await choose(page, /Twice a week/);

  // 1) job prep from the real posting, then practice that interview
  await page.goto("/jobs");
  await page.getByLabel("The job description").fill(posting);
  const t0 = Date.now();
  await page.getByRole("button", { name: "Build my prep" }).click();
  await expect(page).toHaveURL(/\/jobs\/[a-z0-9]+$/, { timeout: 150_000 });
  out.jobAnalysisMs = Date.now() - t0;
  out.jobQuestions = await page.locator("main").innerText().then((t) => t.slice(0, 3000));
  await page.getByRole("button", { name: "Practice this interview" }).click();
  await expect(page).toHaveURL(/\/interview\//, { timeout: 60_000 });
  const jobLog: string[] = [];
  await answerUntilEnd(page, jobLog);
  out.job = { transcript: jobLog, report: await reportFacts(page) };

  // 2) a Security Engineer full interview from the Interviews page
  await page.goto("/interviews");
  await page.getByText(/Other interviewers/).click();
  await page.locator("li", { hasText: "Marcus Bell" }).getByRole("button", { name: "Start" }).click();
  await expect(page).toHaveURL(/\/interview\//, { timeout: 60_000 });
  const seLog: string[] = [];
  await answerUntilEnd(page, seLog);
  out.secEng = { transcript: seLog, report: await reportFacts(page) };

  writeFileSync(".shots/real-check.json", JSON.stringify(out, null, 2));
  await ctx.close();
});
