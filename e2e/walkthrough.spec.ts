import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";
import { expect, test, type Page } from "@playwright/test";
import { choose, confirmEmail, doInterview, email, signUpViaForm } from "./helpers";

/**
 * Records a narrated walkthrough of the app with REAL audio, on the local test database:
 *   - a narrator voice reads every caption (the recording waits for each line to finish),
 *   - in the mock interview, the interviewer's real replies are spoken in the interviewer's voice and the (AI-played)
 *     student's answers in a student voice, so you hear the interview as it happens,
 *   - afterwards every clip is placed at its timestamp and mixed under the video with ffmpeg.
 *
 *   DEMO=1 WT_GEMINI_KEY=... WT_ELEVEN_KEY=... WT_INTERVIEWER_VOICE=... npx playwright test e2e/walkthrough.spec.ts
 * (keys under WT_* names so the app itself keeps voice off and doesn't open the microphone)
 * Output: promo/out/gapcheck-walkthrough-v2.mp4
 */
test.skip(!process.env.DEMO, "set DEMO=1 to record the walkthrough");
test.setTimeout(30 * 60_000);

const OUT = ".shots/walkthrough";
const NARRATOR = "cjVigY5qzO86Huf0OWal"; // Eric (the promo's narrator)
const STUDENT = "TX3LPaxmHKxFdv7VOQHJ"; // Liam (young, casual)
const INTERVIEWER = process.env.WT_INTERVIEWER_VOICE ?? "21m00Tcm4TlvDq8ikWAM";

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
A large university's Information Security Office - State College, PA
The Information Security Office protects the university's systems and data. Interns join the Security Operations Center and work alongside analysts.
Responsibilities: Monitor and triage alerts from the SIEM and EDR tools; investigate phishing reports submitted by faculty and staff; assist with vulnerability scanning and reporting; document findings in tickets; help develop detection use cases.
Requirements: Pursuing a degree in Cybersecurity, IST, Computer Science or related; understanding of TCP/IP networking, Windows and Linux; familiarity with Windows event logs; strong written communication.
Preferred: Experience with Splunk or another SIEM; scripting in Python or PowerShell; CompTIA Security+.`;

/* ── audio: every spoken line is saved with the moment it starts in the recording ── */
const clips: { file: string; at: number }[] = [];
let t0 = 0;
async function tts(text: string, voice: string) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": process.env.WT_ELEVEN_KEY ?? "", "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.2, use_speaker_boost: true } }),
  });
  if (!res.ok) throw new Error(`tts ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const file = `${OUT}/audio/${String(clips.length).padStart(3, "0")}.mp3`;
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  const sec = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());
  return { file, ms: Math.round(sec * 1000) };
}
/** Plays a clip "now" in the recording, then waits until it has finished (plus a breath). */
async function speak(page: Page, text: string, voice: string, pad = 350) {
  const { file, ms } = await tts(text, voice);
  clips.push({ file, at: Date.now() - t0 });
  await page.waitForTimeout(ms + pad);
}

/**
 * Silences longer than 3s (waiting on the AI or a voice to be generated) are shortened to ~2.5s: the start and end of
 * each pause stay (so a scroll or a reply appearing still reads), the middle is cut from both video and audio.
 */
function jumpCut(src: string, dest: string) {
  const len = (f: string) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
  const total = len(src);
  const spans = clips.map((c) => [c.at / 1000, c.at / 1000 + len(c.file)] as const);
  const cuts: [number, number][] = [];
  let prevEnd = 0;
  for (const [start, end] of spans) {
    if (start - prevEnd > 3) cuts.push([prevEnd + 1.2, start - 1.3]);
    prevEnd = Math.max(prevEnd, end);
  }
  if (!cuts.length) return execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-c", "copy", dest]);
  // the parts to keep, trimmed and joined (video and audio together, so they stay in sync)
  const keep: [number, number][] = [];
  let from = 0;
  for (const [a, b] of cuts) {
    keep.push([from, a]);
    from = b;
  }
  keep.push([from, total]);
  const parts = keep.map(([a, b], i) => `[0:v]trim=start=${a.toFixed(3)}:end=${b.toFixed(3)},setpts=PTS-STARTPTS[v${i}];[0:a]atrim=start=${a.toFixed(3)}:end=${b.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`).join(";");
  const graph = `${parts};${keep.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${keep.length}:v=1:a=1[v][a]`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-filter_complex", graph, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "20", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", dest]);
  console.log(`jump cut: ${cuts.length} pauses shortened, ${total.toFixed(0)}s → ${len(dest).toFixed(0)}s`);
}

/* ── captions: a quiet bar at the bottom of the page ── */
async function caption(page: Page, text: string) {
  await page.evaluate((t) => {
    let el = document.getElementById("demo-caption");
    if (!el) {
      el = document.createElement("div");
      el.id = "demo-caption";
      el.setAttribute("style", "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99999;max-width:900px;padding:14px 22px;border-radius:16px;background:rgba(21,23,28,.92);color:#fff;font:500 19px/1.4 'Inter Tight',system-ui,sans-serif;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.25);transition:opacity .25s ease-out;pointer-events:none");
      document.body.appendChild(el);
    }
    el.style.opacity = t ? "1" : "0";
    if (t) el.textContent = t;
  }, text);
}
/** Narrator line: caption on screen while it's spoken. */
async function narrate(page: Page, text: string) {
  await caption(page, text);
  await speak(page, text, NARRATOR);
}

async function glide(page: Page, to: number, ms = 2200) {
  await page.evaluate(
    ([y, d]) =>
      new Promise<void>((done) => {
        const from = window.scrollY;
        const start = performance.now();
        const step = (now: number) => {
          const k = Math.min(1, (now - start) / d);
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
const ai = new GoogleGenAI({ apiKey: process.env.WT_GEMINI_KEY ?? process.env.GEMINI_API_KEY ?? "" });
async function studentReply(history: string, stumble: boolean) {
  const res = await ai.models.generateContent({
    model: "gemini-3.5-flash",
    contents: `${history}\n\nWrite Jordan's next reply.`,
    config: {
      temperature: 0.8,
      thinkingConfig: { thinkingLevel: "MINIMAL" as never },
      systemInstruction: `You are Jordan Lee, a friendly 3rd-year Penn State Cybersecurity Analytics and Operations student in a mock internship interview.
Background: IT support intern at a health clinic, student help desk at Penn State ITS, a home SOC lab with Splunk and Sysmon (detects brute force and new local admins), and a Python phishing header analyzer.
Reply the way you'd talk out loud: 1-2 short sentences (under 35 words), specific, a little informal, no lists, no markdown, no emoji.${
        stumble
          ? " For THIS reply you're unsure: give a partial, hesitant answer (one right idea, admit you're not sure of the rest)."
          : " Answer reasonably well; if the interviewer just gave you a hint, use it. If asked whether you have questions, ask one short question about the team."
      }`,
    },
  });
  return (res.text ?? "").replace(/\s+/g, " ").trim().slice(0, 260);
}

test("narrated walkthrough", async ({ browser }) => {
  mkdirSync(`${OUT}/audio`, { recursive: true });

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
    "A log is a record of what happened on a system, with a time and a source, and analysts use them to see who did what.",
    "Phishing is a fake email that tricks you into clicking a link or giving up your password.",
  ]);
  await s.getByRole("button", { name: "Save my report" }).first().click();
  const me = email("jordan");
  await signUpViaForm(s, "Jordan Lee", me, /Save my report/);
  await confirmEmail(s, me);
  await s.getByRole("button", { name: "Yes, remind me" }).click();
  await expect(s).toHaveURL(/\/home$/);
  writeFileSync(`${OUT}/demo.sql`, execFileSync("node", ["scripts/seed-demo.mjs", me]));
  execFileSync("node", ["scripts/apply-sql.mjs", `${OUT}/demo.sql`]);

  await s.goto("/profile");
  await s.getByRole("button", { name: "Paste the text instead" }).click();
  await s.getByLabel("Paste your resume").fill(RESUME);
  await s.getByRole("button", { name: "Review my resume" }).click();
  await expect(s.getByText("Resume score").first()).toBeVisible({ timeout: 120_000 });

  await s.goto("/jobs");
  await s.getByLabel("The job description").fill(POSTING);
  await s.getByRole("button", { name: "Build my prep" }).click();
  await expect(s).toHaveURL(/\/jobs\/[a-z0-9]+$/, { timeout: 120_000 });
  const jobUrl = new URL(s.url()).pathname;
  // research done (that section is folded on the job page, so it's in the page but not visible)
  await expect(s.getByText("The company", { exact: true })).toBeAttached({ timeout: 180_000 });
  const state = await setup.storageState();
  await setup.close();

  /* ── the recording ── */
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: state, recordVideo: { dir: OUT, size: { width: 1440, height: 900 } } });
  const page = await ctx.newPage();
  t0 = Date.now();

  // 1. landing
  await page.goto("/");
  await page.waitForTimeout(700);
  await narrate(page, "This is Gapcheck. It finds the technical gap you'd get caught on in a real interview, then helps you close it.");
  await glide(page, 1100, 2600);
  await narrate(page, "There are ten tracks, from cybersecurity and software to AI, cloud, finance and supply chain, each with its own interviewer.");
  await glide(page, 0, 1500);

  // 2. home
  await page.goto("/home");
  await page.waitForTimeout(700);
  await narrate(page, "Meet Jordan, a third-year cybersecurity student who has practiced for a month. Readiness went from four to eight.");
  await glide(page, 520, 2000);
  await narrate(page, "Every skill an interviewer checks is scored from real interviews and hands-on work.");
  await glide(page, 0, 1300);

  // 3. resume
  await page.goto("/profile");
  await page.waitForTimeout(700);
  await narrate(page, "Jordan's resume was reviewed the way a recruiter would: a score, what to fix, and stronger bullets.");
  await glide(page, 600, 2200);
  await narrate(page, "It also predicts the questions an interviewer will ask about it.");
  await glide(page, 0, 1300);

  // 4. job prep
  await page.goto(jobUrl);
  await page.waitForTimeout(700);
  await narrate(page, "Jordan pasted a real internship posting. Gapcheck pulled out the questions that employer is likely to ask, and researched the company with sources.");
  await glide(page, 520, 2200);
  await glide(page, 0, 1300);

  // 5. the interview, with the real voices
  await page.getByRole("button", { name: "Practice this interview" }).click();
  await expect(page.getByRole("button", { name: "I'm ready" })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(500);
  await narrate(page, "Now a mock interview built from that posting. It's an internship, so it checks the basics, in plain English. Let's listen in.");
  await page.getByRole("radio", { name: /^Quick/ }).check({ force: true });
  await page.waitForTimeout(400);
  await caption(page, "");
  await page.getByRole("button", { name: "I'm ready" }).click();

  const box = page.getByLabel("Your answer");
  const ended = page.getByText("That's the interview.");
  const bubbles = page.locator("li[data-role]");
  const stageLabel = page.locator("span.t-eyebrow").filter({ hasText: /^(Getting to know you|Your experience|Your questions|Question \d+ of \d+)$/ }).first();
  let stumbled = false;
  for (let turn = 0; turn < 12; turn++) {
    await expect(box.or(ended)).toBeVisible({ timeout: 120_000 });
    if (await ended.isVisible()) {
      // the closing words, spoken
      const last = (await bubbles.last().innerText()).replace(/\s+/g, " ").trim();
      if ((await bubbles.last().getAttribute("data-role")) === "interviewer") await speak(page, last, INTERVIEWER);
      break;
    }
    await expect(box).toBeEditable({ timeout: 120_000 });
    const stage = ((await stageLabel.textContent().catch(() => "")) ?? "").trim();
    const technical = /^Question/.test(stage);
    const lastText = (await bubbles.last().innerText()).replace(/\s+/g, " ").trim();
    await caption(page, technical && !stumbled ? "Jordan isn't sure on this one…" : technical ? "Stuck? The interviewer gives a hint, not a dead end." : "");
    await speak(page, lastText, INTERVIEWER, 450); // the interviewer, out loud
    const roles = await bubbles.evaluateAll((els) => els.map((e) => e.getAttribute("data-role")));
    const texts = await bubbles.allInnerTexts();
    const transcript = texts.map((t, i) => `${roles[i] === "interviewer" ? "INTERVIEWER" : "JORDAN"}: ${t.replace(/\s+/g, " ")}`).join("\n");
    const stumble = technical && !stumbled;
    if (stumble) stumbled = true;
    const reply = await studentReply(transcript, stumble);
    // Jordan answers out loud; the words appear as they're spoken
    const { file, ms } = await tts(reply, STUDENT);
    clips.push({ file, at: Date.now() - t0 });
    await box.click();
    await box.pressSequentially(reply, { delay: Math.max(4, Math.min(60, Math.floor(ms / reply.length))) });
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: "Send" }).click();
  }
  await caption(page, "");
  await narrate(page, "When it's over, three graders score every answer, and a fourth agent checks the report against the transcript.");
  await page.getByRole("button", { name: "See my results" }).click();
  await expect(page.getByRole("heading", { name: /Your #1 gap/ })).toBeVisible({ timeout: 180_000 });
  await page.waitForTimeout(700);

  // 6. report
  await narrate(page, "The report names Jordan's number one gap, in the posting's own words, and the score comes straight from how each answer went.");
  await glide(page, 420, 2000);
  await narrate(page, "Question by question, it shows what a strong answer covers and which points Jordan hit.");
  await glide(page, 1100, 2200);
  await narrate(page, "Then the specific topics to study next.");
  await glide(page, 0, 1400);

  // 7. prove it
  await page.getByRole("button", { name: "Start exercise" }).click();
  await expect(page.getByText("Your task")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(600);
  await narrate(page, "Then prove it: a hands-on task with real-looking evidence, graded line by line.");
  await glide(page, 300, 1400);
  await narrate(page, "Plus fresh drills, a weekly plan, and Penn State mentors who know the exact skill.");
  await glide(page, 0, 1100);

  // 8. close
  await page.goto("/");
  await page.waitForTimeout(500);
  await narrate(page, "Gapcheck. Find your gap before the interviewer does. Built by Team Pingu for the Nittany AI Challenge.");
  await caption(page, "");
  await page.waitForTimeout(1200);
  const video = page.video()!;
  await ctx.close();
  const webm = await video.path();

  /* ── mix: every clip at its timestamp, under the video ── */
  const inputs = clips.flatMap((c) => ["-i", c.file]);
  const delays = clips.map((c, i) => `[${i + 1}:a]adelay=${c.at}|${c.at}[a${i}]`).join(";");
  const mix = `${delays};${clips.map((_, i) => `[a${i}]`).join("")}amix=inputs=${clips.length}:normalize=0:dropout_transition=0,apad[aout]`; // padded, so -shortest ends with the video
  mkdirSync("promo/out", { recursive: true });
  const full = `${OUT}/full.mp4`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", webm, ...inputs, "-filter_complex", mix, "-map", "0:v", "-map", "[aout]", "-c:v", "libx264", "-crf", "20", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", full]);
  writeFileSync(`${OUT}/clips.json`, JSON.stringify(clips, null, 2));
  jumpCut(full, "promo/out/gapcheck-walkthrough-v2.mp4");
  console.log(`walkthrough: ${clips.length} audio clips → promo/out/gapcheck-walkthrough-v2.mp4`);
});
