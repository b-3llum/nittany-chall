import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";
import { expect, test, type Page } from "@playwright/test";
import { choose, confirmEmail, doInterview, email, signUpViaForm } from "./helpers";

/**
 * Records a captioned walkthrough of the app with the REAL AI, on the local test database:
 *   DEMO=1 GEMINI_API_KEY=... DATABASE_URL=... npx playwright test e2e/demo-video.spec.ts
 * Output: .shots/demo-video/*.webm (convert with ffmpeg). The student's answers are written by an AI playing a student.
 */
test.skip(!process.env.DEMO, "set DEMO=1 to record the demo video");
test.setTimeout(20 * 60_000);

const RESUME = `Jordan Lee · jordan.lee@example.edu · State College, PA
EDUCATION
The Pennsylvania State University, B.S. Cybersecurity Analytics and Operations, expected May 2027. GPA 3.5
EXPERIENCE
IT Support Intern, Centre County Health Clinic (Summer 2025)
- Helped staff with password resets and printer issues
- Worked on the phishing awareness thing for the clinic
- Set up new laptops for new hires
Student Help Desk Technician, Penn State ITS (2025 - present)
- Answer student tickets about Wi-Fi, accounts and MFA
PROJECTS
Home SOC Lab (Splunk, Sysmon, Windows Server, Kali Linux)
- Built a lab with a domain controller and two workstations, forwarded logs to Splunk
- Wrote searches to detect brute-force logons and new local admin accounts
Phishing Header Analyzer (Python)
- Script that parses email headers and flags SPF/DKIM/DMARC failures
SKILLS: Python, Splunk, Wireshark, Linux, Windows event logs, Nmap
ACTIVITIES: Competitive Cyber Security Organization (CCSO), member`;

const POSTING = `Cybersecurity Intern - Summer 2027 (Information Security Office)
The Pennsylvania State University - University Park, PA
The Information Security Office protects Penn State's systems and data. Interns join the Security Operations Center and work alongside analysts.
Responsibilities: Monitor and triage alerts from the SIEM and EDR tools; investigate phishing reports submitted by faculty and staff; assist with vulnerability scanning and reporting; document findings in tickets; help develop detection use cases.
Requirements: Pursuing a degree in Cybersecurity, IST, Computer Science or related; understanding of TCP/IP networking, Windows and Linux; familiarity with Windows event logs; strong written communication.
Preferred: Experience with Splunk or another SIEM; scripting in Python or PowerShell; CompTIA Security+.`;

/* ── captions: a quiet bar at the bottom of the page ── */
async function caption(page: Page, text: string, ms = 0) {
  await page.evaluate((t) => {
    let el = document.getElementById("demo-caption");
    if (!el) {
      el = document.createElement("div");
      el.id = "demo-caption";
      el.setAttribute("style", "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99999;max-width:880px;padding:14px 22px;border-radius:16px;background:rgba(21,23,28,.92);color:#fff;font:500 19px/1.4 'Inter Tight',system-ui,sans-serif;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.25);transition:opacity .25s ease-out;pointer-events:none");
      document.body.appendChild(el);
    }
    el.style.opacity = t ? "1" : "0";
    if (t) el.textContent = t;
  }, text);
  if (ms) await page.waitForTimeout(ms);
}

async function glide(page: Page, to: number, ms = 2500) {
  await page.evaluate(
    ([y, d]) =>
      new Promise<void>((done) => {
        const from = window.scrollY;
        const t0 = performance.now();
        const step = (now: number) => {
          const k = Math.min(1, (now - t0) / d);
          const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          window.scrollTo(0, from + (y - from) * e);
          if (k < 1) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      }),
    [to, ms] as const,
  );
}

/* ── an AI playing the student ── */
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? "" });
async function studentReply(history: string, stumble: boolean) {
  const res = await ai.models.generateContent({
    model: "gemini-3.5-flash",
    contents: `${history}\n\nWrite Jordan's next reply.`,
    config: {
      temperature: 0.8,
      thinkingConfig: { thinkingLevel: "MINIMAL" as never },
      systemInstruction: `You are Jordan Lee, a friendly 3rd-year Penn State Cybersecurity Analytics and Operations student in a mock interview.
Background: IT support intern at a health clinic, student help desk at Penn State ITS, a home SOC lab with Splunk and Sysmon (detects brute force and new local admins), and a Python phishing header analyzer.
Reply the way you'd talk: 2-4 sentences, specific, a little informal, no lists, no markdown.${
        stumble
          ? " For THIS reply you're unsure: give a partial, hesitant answer (mention one right idea, admit you're not sure of the rest)."
          : " Answer reasonably well; if the interviewer just gave you a hint, use it to give a better answer. If asked whether you have questions, ask one thoughtful question about the team."
      }`,
    },
  });
  return (res.text ?? "").replace(/\s+/g, " ").trim().slice(0, 600);
}

test("demo walkthrough", async ({ browser }) => {
  mkdirSync(".shots/demo-video", { recursive: true });

  /* ── setup (not recorded): a student with a month of history, a reviewed resume and a researched posting ── */
  const setup = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const s = await setup.newPage();
  await s.goto("/start");
  await choose(s, /I'm a student/);
  await choose(s, /SOC Analyst/);
  await s.getByRole("button", { name: "Let's go" }).click();
  await choose(s, /Third year/);
  await choose(s, /An internship/);
  await choose(s, /Within 2 weeks/);
  await choose(s, /A few/);
  await choose(s, /Twice a week/);
  await s.getByRole("button", { name: "Start interview" }).click();
  await doInterview(s, [
    "Hi! I'm a third-year Cybersecurity Analytics and Operations student. I got into security through a home lab with Splunk.",
    "I'd look at the authentication logs for that account, check the source IP and location, and see if there were failed attempts first.",
    "I think I'd check DNS first since the IP works, then whether port 443 is reachable.",
  ]);
  await s.getByRole("button", { name: "Save my report" }).first().click();
  const me = email("jordan");
  await signUpViaForm(s, "Jordan Lee", me, /Save my report/);
  await confirmEmail(s, me);
  await s.getByRole("button", { name: "Yes, remind me" }).click();
  await expect(s).toHaveURL(/\/home$/);
  writeFileSync(".shots/demo.sql", execFileSync("node", ["scripts/seed-demo.mjs", me]));
  execFileSync("node", ["scripts/apply-sql.mjs", ".shots/demo.sql"]);

  await s.goto("/profile");
  await s.getByRole("button", { name: "Paste the text instead" }).click();
  await s.getByLabel("Paste your resume").fill(RESUME);
  await s.getByRole("button", { name: "Review my resume" }).click();
  await expect(s.getByText("Resume score")).toBeVisible({ timeout: 90_000 });

  await s.goto("/jobs");
  await s.getByLabel("The job description").fill(POSTING);
  await s.getByRole("button", { name: "Build my prep" }).click();
  await expect(s).toHaveURL(/\/jobs\/[a-z0-9]+$/, { timeout: 90_000 });
  const jobUrl = new URL(s.url()).pathname;
  await expect(s.getByText("The company")).toBeVisible({ timeout: 120_000 });
  const state = await setup.storageState();
  await setup.close();

  /* ── the recording ── */
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: state, recordVideo: { dir: ".shots/demo-video", size: { width: 1440, height: 900 } } });
  const page = await ctx.newPage();

  // 1. landing
  await page.goto("/");
  await page.waitForTimeout(800);
  await caption(page, "Gapcheck finds the technical gap you'd get caught on in a real interview, then helps you close it.", 3500);
  await glide(page, 1100, 3000);
  await caption(page, "Three tracks, each with its own interviewer: cybersecurity, software engineering and data science.", 3200);
  await glide(page, 0, 1800);

  // 2. home
  await page.goto("/home");
  await page.waitForTimeout(800);
  await caption(page, "Jordan has practiced for a month: readiness went from 5 to 8.", 3500);
  await glide(page, 520, 2200);
  await caption(page, "Every skill an interviewer checks, scored from interviews and hands-on work.", 3000);
  await glide(page, 0, 1500);

  // 3. resume
  await page.goto("/profile");
  await page.waitForTimeout(800);
  await caption(page, "Jordan uploaded a resume. It's reviewed like a recruiter would: a score and what to fix.", 3500);
  await glide(page, 600, 2500);
  await caption(page, "Weak bullets rewritten, and the questions an interviewer will ask about it.", 3200);
  await glide(page, 0, 1500);

  // 4. job prep
  await page.goto(jobUrl);
  await page.waitForTimeout(800);
  await caption(page, "Jordan pasted a real internship posting. Gapcheck researched the company and team on the web, with sources.", 4000);
  await glide(page, 520, 2500);
  await caption(page, "It knows which skills this job leans on, and how ready Jordan is for each.", 3200);
  await glide(page, 0, 1500);

  // 5. the interview
  await caption(page, "Now a mock interview built from that posting.", 1800);
  await page.getByRole("button", { name: "Practice this interview" }).click();
  await expect(page.getByRole("button", { name: "I'm ready" })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(600);
  await caption(page, "The interviewer is an AI that interviews like a professional in the field. Students can answer out loud or type.", 3500);
  await page.getByRole("radio", { name: /Quick/ }).check({ force: true });
  await page.waitForTimeout(500);
  await caption(page, "");
  await page.getByRole("button", { name: "I'm ready" }).click();

  const box = page.getByLabel("Your answer");
  const ended = page.getByText("That's the interview.");
  const bubbles = page.locator("li[data-role]");
  let stumbled = false;
  const label: Record<string, string> = {
    "Getting to know you": "She introduces herself and starts with a minute about Jordan. This part isn't scored.",
    "Your experience": "Then a question about Jordan's own resume and the role.",
  };
  for (let turn = 0; turn < 12; turn++) {
    await expect(box.or(ended)).toBeVisible({ timeout: 90_000 });
    if (await ended.isVisible()) break;
    await expect(box).toBeEditable({ timeout: 90_000 });
    const stage = (await page.locator("main .t-eyebrow").first().textContent())?.trim() ?? "";
    const technical = /^Question/.test(stage);
    if (label[stage]) await caption(page, label[stage]);
    else if (technical && !stumbled) await caption(page, "Technical questions start easy and adapt. Jordan isn't sure on this one…");
    else if (technical) await caption(page, "When Jordan is stuck, she gives a hint instead of moving on.");
    else await caption(page, "");
    await page.waitForTimeout(1600);
    const roles = await bubbles.evaluateAll((els) => els.map((e) => e.getAttribute("data-role")));
    const texts = await bubbles.allInnerTexts();
    const transcript = texts.map((t, i) => `${roles[i] === "interviewer" ? "INTERVIEWER" : "JORDAN"}: ${t.replace(/\s+/g, " ")}`).join("\n");
    const stumble = technical && !stumbled;
    if (stumble) stumbled = true;
    const reply = await studentReply(transcript, stumble);
    await box.click();
    await box.pressSequentially(reply, { delay: 6 });
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Send" }).click();
  }
  await caption(page, "When it's over, the report is already being written by three independent AI graders.", 3000);
  await page.getByRole("button", { name: "See my results" }).click();
  await expect(page.getByRole("heading", { name: /Your #1 gap/ })).toBeVisible({ timeout: 120_000 });
  await page.waitForTimeout(800);

  // 6. report
  await caption(page, "The report names Jordan's #1 gap and explains exactly what set the score.", 3500);
  await glide(page, 420, 2200);
  await caption(page, "Question by question: what a strong answer covers, which points Jordan hit, and hints used.", 3500);
  await glide(page, 1100, 2500);
  await caption(page, "Specific topics to study next, and feedback on the intro and the experience story.", 3500);
  await glide(page, 1900, 2500);
  await page.waitForTimeout(1200);
  await glide(page, 0, 1500);

  // 7. prove it
  await page.getByRole("button", { name: "Start exercise" }).click();
  await expect(page.getByText("Your task")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(800);
  await caption(page, "Then prove it: a hands-on task with real-looking logs, graded line by line.", 3800);
  await glide(page, 300, 1500);
  await caption(page, "Plus fresh drills, a weekly plan, and verified Penn State mentors who know the skill.", 3800);
  await glide(page, 0, 1200);

  // 8. close
  await page.goto("/");
  await page.waitForTimeout(600);
  await caption(page, "Gapcheck: find the gap before the interviewer does. Built by Team Pingu for the Nittany AI Challenge.", 4500);
  await caption(page, "", 800);
  await ctx.close();
});
