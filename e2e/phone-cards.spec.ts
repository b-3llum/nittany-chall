import { mkdirSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";
import { expect, test, type Page } from "@playwright/test";
import { choose, confirmEmail, email, signUpViaForm } from "./helpers";

/**
 * Real-AI phone screenshots (390x844 @2x) for marketing cards: DEMO=1 npx playwright test e2e/phone-cards.spec.ts
 * Writes .shots/cards/*.png. Local test database only.
 */
test.skip(!process.env.DEMO, "set DEMO=1");
test.setTimeout(12 * 60_000);

const RESUME = `Jordan Lee · State College, PA
EDUCATION: The Pennsylvania State University, B.S. Cybersecurity Analytics and Operations, expected May 2027. GPA 3.5
EXPERIENCE: IT Support Intern, Centre County Health Clinic (Summer 2025): helped staff with password resets and printer issues; worked on the phishing awareness thing for the clinic; set up new laptops.
Student Help Desk Technician, Penn State ITS (2025-present): answer student tickets about Wi-Fi, accounts and MFA.
PROJECTS: Home SOC Lab (Splunk, Sysmon, Windows Server, Kali): built a lab with a domain controller and two workstations, forwarded logs to Splunk; wrote searches to detect brute-force logons and new local admins.
Phishing Header Analyzer (Python): parses email headers and flags SPF/DKIM/DMARC failures.
SKILLS: Python, Splunk, Wireshark, Linux, Windows event logs, Nmap`;

const POSTING = `Cybersecurity Intern - Summer 2027 (Information Security Office)
The Pennsylvania State University - University Park, PA
Interns join the Security Operations Center and work alongside analysts. Responsibilities: monitor and triage alerts from the SIEM and EDR tools; investigate phishing reports from faculty and staff; assist with vulnerability scanning; document findings in tickets; help develop detection use cases.
Requirements: pursuing a degree in Cybersecurity, IST, Computer Science or related; TCP/IP networking, Windows and Linux; Windows event logs; strong written communication. Preferred: Splunk or another SIEM; Python or PowerShell; Security+.`;

async function snap(page: Page, name: string) {
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `.shots/cards/${name}.png` });
}

test("phone cards", async ({ browser }) => {
  mkdirSync(".shots/cards", { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();

  await page.goto("/");
  await snap(page, "1-landing");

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
  await expect(page.getByRole("button", { name: "I'm ready" })).toBeVisible({ timeout: 30_000 });
  await snap(page, "2-lobby");
  await page.getByRole("button", { name: "I'm ready" }).click();

  // real interview: wait for Dana's greeting, then answer each turn
  const box = page.getByLabel("Your answer");
  const ended = page.getByText("That's the interview.");
  const answers = [
    "Hi Dana! I'm a third-year Cybersecurity Analytics and Operations student. I got hooked on security building a home SOC lab with Splunk and Sysmon.",
    "I'd check the security logs for failed logons, event 4625, then look for a 4624 success from the same IP, and if it got in I'd disable the account and escalate.",
    "Hmm, I think I'd look at DNS first since the IP works, and maybe whether port 443 is blocked, but I'm not totally sure about the rest.",
    "Oh right, I'd check whether the certificate is valid too, and test from another machine to see if it's just this user.",
    "Thanks! No questions from me, this was really helpful.",
  ];
  for (let i = 0; i < 8; i++) {
    await expect(box.or(ended)).toBeVisible({ timeout: 90_000 });
    if (await ended.isVisible()) break;
    await expect(box).toBeEditable({ timeout: 90_000 });
    if (i === 0) await snap(page, "3-interview");
    const texts = await page.locator("li[data-role='interviewer']").allInnerTexts();
    const reply = await new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? "" }).models.generateContent({
      model: "gemini-3.5-flash",
      contents: `The interviewer just said:\n"${(texts.at(-1) ?? "").replace(/\s+/g, " ")}"\n\nAnswer exactly that question as Jordan, directly and correctly, in 3-4 spoken sentences. If it's 'tell me about yourself', give a short intro.`,
      config: { temperature: 0.7, thinkingConfig: { thinkingLevel: "MINIMAL" as never }, systemInstruction: "You are Jordan Lee, a capable 3rd-year Penn State Cybersecurity Analytics and Operations student with a home SOC lab (Splunk, Sysmon) and help desk experience. Answer the interviewer's actual question well: specific, correct, 3-4 spoken sentences, no lists, no markdown." },
    });
    await box.fill((reply.text ?? answers[i] ?? "Thanks!").replace(/\s+/g, " ").trim().slice(0, 600));
    await page.getByRole("button", { name: "Send" }).click();
  }
  await page.getByRole("button", { name: "See my results" }).click();
  await expect(page.getByRole("heading", { name: /Your #1 gap/ })).toBeVisible({ timeout: 120_000 });
  await snap(page, "4-report");

  await page.getByRole("button", { name: "Save my report" }).first().click();
  const me = email("cards");
  await signUpViaForm(page, "Jordan Lee", me, /Save my report/);
  await confirmEmail(page, me);
  await page.getByRole("button", { name: "Yes, remind me" }).click();
  await expect(page).toHaveURL(/\/home$/);

  await page.goto("/profile");
  await page.getByRole("button", { name: "Paste the text instead" }).click();
  await page.getByLabel("Paste your resume").fill(RESUME);
  await page.getByRole("button", { name: "Review my resume" }).click();
  await expect(page.getByText("Resume score")).toBeVisible({ timeout: 120_000 });
  await snap(page, "5-resume");

  await page.goto("/jobs");
  await page.getByLabel("The job description").fill(POSTING);
  await page.getByRole("button", { name: "Build my prep" }).click();
  await expect(page).toHaveURL(/\/jobs\/[a-z0-9]+$/, { timeout: 120_000 });
  await expect(page.getByText("The company")).toBeVisible({ timeout: 150_000 });
  await page.getByText("Company and team research").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -60));
  await snap(page, "6-jobprep");
  await ctx.close();
});
