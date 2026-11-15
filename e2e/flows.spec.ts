import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { choose, clearMailbox, confirmEmail, doInterview, email, latestEmail, RUN, signUpViaForm } from "./helpers";

test.describe.configure({ mode: "serial" });

const STUDENT = email("student");
const MENTOR = email("mentor");
const MENTOR_NAME = `Morgan ${RUN}`;
const FACULTY = email("faculty");
const ADMIN = "admin@gapcheck.test"; // matches ADMIN_EMAIL in .env.local
const ADMIN_PASSWORD = "local-admin-Test-pw!"; // stable across runs (local test DB only)

let student: Page, mentor: Page, admin: Page;
const contexts: BrowserContext[] = [];
async function newPage(browser: Browser) {
  const ctx = await browser.newContext();
  contexts.push(ctx);
  return ctx.newPage();
}

test.beforeAll(async () => clearMailbox());
test.afterAll(async () => Promise.all(contexts.map((c) => c.close())));

test("student: onboarding → mini interview → report → sign up → confirm → home", async ({ browser }) => {
  student = await newPage(browser);
  await student.goto("/");
  await student.getByRole("link", { name: "Start a mock interview" }).click();

  await choose(student, /I'm a student/);
  await choose(student, /SOC Analyst/);
  await student.getByRole("button", { name: "Let's go" }).click();
  await choose(student, /Third year/);
  await choose(student, /An internship/);
  await choose(student, /Within 2 weeks/);
  await choose(student, /A few/);
  await choose(student, /Twice a week/);
  await student.getByRole("button", { name: "Start interview" }).click();

  await doInterview(student, ["I would check the login logs for the source IP and time.", "Honestly I'm not sure how to detect that."]);
  // a 2-answer mini interview gives an early read, not a number, and it's an internship screen (their goal)
  await expect(student.getByText("Early read", { exact: true })).toBeVisible();
  await expect(student.getByText(/A full interview gives your score/)).toBeVisible();
  await expect(student.getByText(/Internship screen/)).toBeVisible();

  await student.getByRole("button", { name: "Save my report" }).first().click();
  await expect(student.getByRole("heading", { name: "Save your report" })).toBeVisible();
  await signUpViaForm(student, "Sam", STUDENT, /Save my report/);

  await confirmEmail(student, STUDENT);
  // back in onboarding, signed in: pledged → reminders ask
  await expect(student.getByRole("heading", { name: "Want a weekly nudge?" })).toBeVisible();
  await student.getByRole("button", { name: "Yes, remind me" }).click();
  await expect(student).toHaveURL(/\/home$/);
  await expect(student.getByRole("heading", { name: /Welcome back, Sam/ })).toBeVisible();
  await expect(student.getByText(/within 2 weeks/i)).toBeVisible(); // onboarding answer echoed on home
});

test("student: hands-on exercise is graded, a drill is generated, progress shows", async () => {
  await student.getByText("Recent interviews").click(); // history is folded on home
  await student.getByRole("link", { name: /Tier 1 SOC Analyst · mini/ }).click();
  await expect(student.getByRole("heading", { name: /Your #1 gap/ })).toBeVisible();
  await student.getByRole("button", { name: "Start exercise" }).click();
  await expect(student).toHaveURL(/\/practice\//);
  if (process.env.SHOTS) {
    await expect(student.getByText("Your task")).toBeVisible();
    await student.screenshot({ path: ".shots/practice-desktop.png", fullPage: true });
    await student.setViewportSize({ width: 390, height: 844 });
    await student.screenshot({ path: ".shots/practice-phone.png", fullPage: true });
    await student.setViewportSize({ width: 1280, height: 720 });
  }

  await student.getByLabel("Your answer").fill("too short");
  await student.getByRole("button", { name: "Submit answer" }).click();
  await expect(student.getByText(/Write a bit more/)).toBeVisible();

  await student.getByLabel("Your answer").fill(
    "This looks like a brute-force attack over RDP from one external IP. The 4625 events are failed logons, the 4624 is the successful logon, " +
      "4672 shows special privileges, and 4720/4732 show a new account added to Administrators, which is persistence. I would isolate the host, " +
      "disable the accounts, block the IP and escalate to the IR lead.",
  );
  await student.getByRole("button", { name: "Submit answer" }).click();
  await expect(student.getByText("What you missed")).toBeVisible();
  await expect(student.getByText("8/10", { exact: true })).toBeVisible();

  await student.getByRole("button", { name: "New drill on this skill" }).click();
  await expect(student.getByRole("heading", { name: /Mock drill/ })).toBeVisible();

  await student.goto("/home");
  await expect(student.getByRole("heading", { name: "Your skills" })).toBeVisible();
  await expect(student.getByText(/1 attempt · first score/)).toBeVisible();
  // the path shows the first two steps done and points at practice next
  await expect(student.locator('li[aria-current="step"]')).toContainText("Practice");
  if (process.env.SHOTS) await student.screenshot({ path: ".shots/home-desktop.png", fullPage: true });
});

test("student: full interview from home", async () => {
  await student.goto("/home");
  await student.getByRole("button", { name: "Start" }).first().click();
  await expect(student).toHaveURL(/\/interview\//);
  // lobby: internship by default for this student (their goal), with no difficulty choice; switch to full-time
  await expect(student.getByRole("radio", { name: /^Internship/ })).toBeChecked();
  await expect(student.getByRole("radio", { name: /Stretch/ })).toHaveCount(0);
  await student.getByRole("radio", { name: /^Full-time/ }).check({ force: true });
  await expect(student.getByRole("radio", { name: /^Deep 6 questions/ })).toBeVisible();
  await student.getByRole("radio", { name: /Stretch/ }).check({ force: true });
  await student.getByLabel("Start with").selectOption("log_analysis");
  await doInterview(student, ["Answer one with some detail.", "Answer two.", "Answer three.", "Answer four."]);
  await expect(student.getByText("Full interview")).toBeVisible();
  await expect(student.getByRole("heading", { name: "Question by question" })).toBeVisible();
  await expect(student.getByRole("heading", { name: "Delivery coach" })).toBeVisible();
  // tester survey
  await student.getByRole("radio", { name: "4", exact: true }).first().check({ force: true });
  await student.getByRole("radio", { name: "Partly" }).check({ force: true });
  await student.getByRole("radio", { name: "9", exact: true }).check({ force: true });
  await student.getByRole("radio", { name: "Model answers" }).check({ force: true });
  await student.getByLabel(/Anything confusing/).fill("The shared screen snippet was great.");
  await student.getByRole("button", { name: "Send feedback" }).click();
  await expect(student.getByText("Thanks! This goes straight")).toBeVisible();
  await expect(student.getByRole("button", { name: "Start exercise" })).toBeVisible();
});

test("student: shares a result card, hides the name, then stops sharing", async ({ browser }) => {
  // still on the full-interview report; sharing is optional, so it's folded
  await student.getByRole("heading", { name: "Share your result" }).click();
  await student.getByRole("button", { name: "Create share link" }).click();
  const link = await student.getByLabel("Share link").inputValue();
  expect(link).toMatch(/\/card\/[\w-]{10,}$/);
  const path = new URL(link).pathname;

  const visitor = await newPage(browser);
  await visitor.goto(path);
  await expect(visitor.getByRole("heading", { name: "Sam" })).toBeVisible();
  await expect(visitor.getByText("Interview readiness")).toBeVisible();
  await expect(visitor.getByText("The shared screen snippet")).toHaveCount(0);
  const og = await visitor.request.get(`${path}/opengraph-image`);
  expect(og.status()).toBe(200);
  expect(og.headers()["content-type"]).toContain("image/png");
  const ogTag = await visitor.locator('meta[property="og:image"]').getAttribute("content");
  expect(ogTag).toContain(`${path}/opengraph-image`);
  if (process.env.SHOTS) {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(".shots/card-og.png", await og.body());
    await visitor.screenshot({ path: ".shots/card-page.png", fullPage: true });
    await student.getByRole("heading", { name: "Share your result" }).scrollIntoViewIfNeeded();
    await student.screenshot({ path: ".shots/card-panel.png" });
  }

  await student.getByLabel("Show my name on the card").uncheck();
  await expect(student.getByLabel("Show my name on the card")).not.toBeChecked();
  await expect.poll(async () => (await visitor.reload(), await visitor.getByRole("heading", { level: 1 }).textContent())).toBe("A Penn State student");

  await student.reload();
  await student.getByRole("heading", { name: "Share your result" }).click();
  await expect(student.getByText(/Opened \d+ times/)).toBeVisible();
  await student.getByRole("button", { name: "Stop sharing" }).click();
  await expect(student.getByRole("button", { name: "Create share link" })).toBeVisible();
  const gone = await visitor.goto(path);
  expect(gone?.status()).toBe(404);
});

test("student: adds a resume, gets a review, and the next interview asks about it", async () => {
  await student.goto("/profile");
  await student.getByRole("button", { name: "Paste the text instead" }).click();
  await student.getByLabel("Paste your resume").fill(
    "Sam Student · sam@example.edu\nPenn State University, B.S. Information Sciences and Technology, expected 2027\n" +
      "Projects: Campus Wi-Fi monitor (Python, Grafana): built a dashboard that tracks access point uptime across dorms.\n" +
      "Experience: IT Help Desk, Penn State ITS, 2025-present: helped students and staff with account and network issues.\nSkills: Python, Linux, Wireshark",
  );
  await student.getByRole("button", { name: "Review my resume" }).click();
  await expect(student.getByText("Resume score")).toBeVisible();
  await expect(student.getByRole("heading", { name: "What to fix" })).toBeVisible();
  await expect(student.getByText("I saw you built a campus Wi-Fi monitor").first()).toBeVisible();
  if (process.env.SHOTS) {
    await student.screenshot({ path: ".shots/profile-desktop.png", fullPage: true });
    await student.setViewportSize({ width: 390, height: 844 });
    await student.screenshot({ path: ".shots/profile-phone.png", fullPage: true });
    await student.emulateMedia({ colorScheme: "dark" });
    await student.screenshot({ path: ".shots/profile-phone-dark.png", fullPage: true });
    await student.emulateMedia({ colorScheme: "light" });
    await student.setViewportSize({ width: 1280, height: 720 });
  }

  await student.goto("/home");
  await student.getByRole("button", { name: "Start" }).first().click();
  await expect(student).toHaveURL(/\/interview\//);
  await doInterview(student, []);
  await student.getByRole("heading", { name: "Transcript" }).click(); // folded on the report
  await expect(student.getByText(/I saw you built a campus Wi-Fi monitor/).first()).toBeVisible(); // in the transcript
});

test("student: adds a job posting, gets a researched brief, and practices that interview", async () => {
  await student.goto("/jobs");
  await student.getByLabel("Company").fill("Example Health");
  await student.getByLabel("The job description").fill(
    "SOC Analyst Intern, Security Operations. You will monitor alerts in our SIEM, triage suspicious logins and phishing reports, " +
      "write clear incident tickets and help the team respond to incidents across our hospitals. Requirements: Windows event logs, " +
      "networking basics, curiosity and clear writing. Nice to have: Splunk, scripting in Python.",
  );
  await student.getByRole("button", { name: "Build my prep" }).click();
  await expect(student).toHaveURL(/\/jobs\/[a-z0-9]+$/);
  await expect(student.getByRole("heading", { name: "SOC Analyst Intern" })).toBeVisible();
  // research lands (the page refreshes itself), folded under its heading
  await expect(student.getByRole("heading", { name: "Company and team research" })).toBeVisible();
  await expect(student.getByText(/\d+ sources?$/).first()).toBeVisible({ timeout: 30_000 });
  await student.getByRole("heading", { name: "Company and team research" }).click();
  await expect(student.getByText("Example Health runs hospitals in Pennsylvania.")).toBeVisible();
  await expect(student.getByText("Why do you want to work in security at a hospital?")).toBeVisible();
  if (process.env.SHOTS) {
    await student.screenshot({ path: ".shots/job-desktop.png", fullPage: true });
    await student.setViewportSize({ width: 390, height: 844 });
    await student.screenshot({ path: ".shots/job-phone.png", fullPage: true });
    await student.emulateMedia({ colorScheme: "dark" });
    await student.goto("/home");
    await student.waitForTimeout(800);
    const wide = await student.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && ![...e.children].some((c) => c.getBoundingClientRect().right > window.innerWidth + 1))
        .slice(0, 8)
        .map((e) => `${e.tagName} ${String((e as HTMLElement).className).slice(0, 90)} w=${Math.round(e.getBoundingClientRect().width)}`),
    );
    expect(wide, "nothing on the phone home page sticks out sideways").toEqual([]);
    await student.screenshot({ path: ".shots/home-dark.png", fullPage: true });
    await student.emulateMedia({ colorScheme: "light" });
    await student.setViewportSize({ width: 1280, height: 720 });
    await student.goBack();
  }

  await student.getByRole("button", { name: "Practice this interview" }).click();
  await expect(student).toHaveURL(/\/interview\//);
  // the lobby names the posting, and the posting (not a skill picker) decides the questions
  await expect(student.getByRole("heading", { name: "Practice for this job" })).toBeVisible();
  await expect(student.getByText("SOC Analyst Intern").first()).toBeVisible();
  await expect(student.getByLabel("Start with")).toHaveCount(0);
  await doInterview(student, []);
  // the posting's own technical question is asked, not just generic bank questions
  await student.getByRole("heading", { name: "Transcript" }).click();
  await expect(student.getByText(/A nurse's account logs in from two states/).first()).toBeVisible();
});

test("direct sign-up: account first, then onboarding starts at the role question", async ({ browser }) => {
  const page = await newPage(browser);
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create your free account" })).toBeVisible();
  const me = email("direct");
  await signUpViaForm(page, "Direct Signup", me, /Create account/);
  await confirmEmail(page, me);
  await expect(page.getByRole("heading", { name: "Who are you joining as?" })).toBeVisible();
  await page.close();
});

test("viewing the mentor join page (or a prefetch of it) never sets the role", async ({ browser }) => {
  const page = await newPage(browser);
  await page.goto("/mentors/join");
  await page.goto("/start");
  await expect(page.getByRole("heading", { name: "Who are you joining as?" })).toBeVisible();
  await page.close();
});

test("mentor: join → profile → expertise → availability → conduct → pending approval", async ({ browser }) => {
  mentor = await newPage(browser);
  await mentor.goto("/mentors/join");
  await mentor.getByRole("button", { name: "Continue as a mentor" }).click();
  await expect(mentor.getByRole("heading", { name: "Create your mentor account" })).toBeVisible();
  await signUpViaForm(mentor, MENTOR_NAME, MENTOR, /Create account/);
  await confirmEmail(mentor, MENTOR);

  await expect(mentor.getByRole("heading", { name: "Tell students who you are" })).toBeVisible();
  await mentor.getByLabel("Job title").fill("SOC Analyst II");
  await mentor.getByLabel("Company").fill("Example Health Systems");
  await mentor.getByLabel(/Penn State program/).fill("B.S. Cybersecurity Analytics and Operations");
  await mentor.getByLabel(/Graduation year/).fill("2021");
  await mentor.getByRole("button", { name: "Continue" }).click();

  await expect(mentor.getByRole("heading", { name: "What can you help with?" })).toBeVisible();
  await mentor.getByText("Windows Log Analysis").click();
  await mentor.getByText("Incident Response Process").click();
  await mentor.getByRole("button", { name: "Continue" }).click();

  await expect(mentor.getByRole("heading", { name: "How many students per month?" })).toBeVisible();
  await mentor.getByRole("button", { name: "Continue" }).click();

  await expect(mentor.getByRole("heading", { name: "Our code of conduct" })).toBeVisible();
  await mentor.getByRole("button", { name: "I agree" }).click();
  await expect(mentor).toHaveURL(/\/home$/);
  await expect(mentor.getByText("We're reviewing your profile")).toBeVisible();
});

test("admin: approves the mentor; funnel is visible", async ({ browser }) => {
  admin = await newPage(browser);
  await admin.goto("/");
  const headers = { origin: "http://localhost:3000" };
  // The admin address is fixed (ADMIN_EMAIL), so it may exist from an earlier run with an older password.
  // Sign-up never reveals whether an email exists, so: sign in if we can, otherwise reset via a fresh address flow.
  const signIn = await admin.request.post("/api/auth/sign-in/email", { data: { email: ADMIN, password: ADMIN_PASSWORD }, headers });
  if (!signIn.ok()) {
    await admin.request.post("/api/auth/sign-up/email", { data: { name: "Admin", email: ADMIN, password: ADMIN_PASSWORD, callbackURL: "/home" }, headers });
    await confirmEmail(admin, ADMIN);
  }
  await admin.goto("/admin");
  await expect(admin.getByRole("heading", { name: "Admin" })).toBeVisible();
  await expect(admin.getByText("Got a gap report")).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Tester feedback" })).toBeVisible();
  await expect(admin.getByText("The shared screen snippet was great.").first()).toBeVisible();
  // analytics: accounts with their activity, visitors labeled by browser (never a full IP), and their path
  await admin.getByRole("link", { name: "Visitors and analytics" }).click();
  await expect(admin.getByRole("heading", { name: "Analytics" })).toBeVisible();
  await expect(admin.getByRole("cell", { name: new RegExp(STUDENT) })).toBeVisible();
  const visitor = admin.locator("details").filter({ has: admin.locator("summary", { hasText: /^V-[2-9A-Z]{6}/ }) }).filter({ hasText: "Sam" }).first();
  await expect(visitor).toContainText(/V-[2-9A-Z]{6}/);
  await visitor.locator("summary").click();
  await expect(visitor.getByText("Got a report").first()).toBeVisible();
  await expect(visitor.getByText("/home").first()).toBeVisible();
  expect(await admin.locator("main").innerText()).not.toMatch(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/); // IPs are truncated
  // an admin can open anyone's interview read-only, and is told the view is logged
  await admin.locator("a[href^='/admin/interviews/']").first().click();
  await expect(admin.getByText(/Admin view · read-only · this view is logged/)).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Transcript" })).toBeVisible();
  await expect(admin.getByRole("button", { name: /Start exercise|New drill|Try again/ })).toHaveCount(0);
  await admin.goto("/admin");
  const row = admin.locator("li", { hasText: MENTOR });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(admin.locator("li", { hasText: MENTOR })).toHaveCount(0);
  expect((await latestEmail(MENTOR, /approved/i)).to).toBe(MENTOR);
  expect((await latestEmail(ADMIN, /New mentor to approve/)).link).toContain("/admin");
});

test("student finds the mentor, sends a request; mentor accepts; student sees contact", async () => {
  await student.goto("/mentors?track=cybersecurity");
  const card = student.getByRole("link", { name: new RegExp(MENTOR_NAME) });
  const more = student.getByText(/Show \d+ more mentors?/);
  await student.getByText(/^\d+ mentors?$|close matches/).first().waitFor(); // results rendered (the test DB keeps every run's mentor)
  if (await more.isVisible()) await more.click(); // only the best 9 show before "Show more"
  await expect(card).toBeVisible();
  await card.click();
  await student.getByRole("button", { name: /Draft it for me/ }).click();
  await expect(student.getByLabel(/Message to Morgan/)).toHaveValue(/Penn State student/);
  await student.getByRole("button", { name: "Send request" }).click();
  await expect(student.getByText("Request sent")).toBeVisible();
  expect((await latestEmail(MENTOR, /would like a 15-minute chat/)).to).toBe(MENTOR);

  await mentor.goto("/home");
  await mentor.getByRole("button", { name: "Accept" }).click();
  await expect(mentor.getByText("Accepted", { exact: true })).toBeVisible();
  expect((await latestEmail(STUDENT, /accepted your request/)).to).toBe(STUDENT);

  await student.goto("/home");
  await expect(student.getByText(MENTOR)).toBeVisible();

  // live conversation: both have the thread open; nothing is reloaded from here on
  await student.goto("/messages");
  await student.getByRole("link", { name: new RegExp(MENTOR_NAME) }).click();
  await expect(student.getByRole("list", { name: "Messages" })).toBeVisible();

  await mentor.getByRole("textbox", { name: "Message" }).fill("Happy to help! Does Thursday at 5 work for a quick call?");
  await mentor.getByRole("button", { name: "Send message" }).click();
  await expect(mentor.getByRole("list", { name: "Messages" }).getByText("Does Thursday at 5 work")).toBeVisible();
  // arrives on the student's open page by itself, and the mentor sees the read receipt
  await expect(student.getByRole("list", { name: "Messages" }).getByText("Does Thursday at 5 work")).toBeVisible({ timeout: 10_000 });
  await expect(mentor.getByText("Seen", { exact: true })).toBeVisible({ timeout: 10_000 });

  // typing indicator, then the reply arrives live
  await student.getByRole("textbox", { name: "Message" }).pressSequentially("Thursday works", { delay: 30 });
  await expect(mentor.getByLabel(/is typing/)).toBeVisible({ timeout: 10_000 });
  await student.getByRole("textbox", { name: "Message" }).pressSequentially(", thank you!");
  await student.getByRole("button", { name: "Send message" }).click();
  await expect(student.getByRole("list", { name: "Messages" }).getByText("Thursday works, thank you!")).toBeVisible();
  await expect(mentor.getByRole("list", { name: "Messages" }).getByText("Thursday works, thank you!")).toBeVisible({ timeout: 10_000 });
});

test("email opt-out: settings toggle and signed unsubscribe link", async () => {
  await student.goto("/settings");
  await student.getByLabel(/Email me about new messages/).uncheck();
  await student.getByRole("button", { name: "Save" }).nth(1).click();
  await expect(student.getByText("Saved.")).toBeVisible();
  await expect(student.getByLabel(/Email me about new messages/)).not.toBeChecked();
  await student.getByLabel(/Email me about new messages/).check();
  await student.getByRole("button", { name: "Save" }).nth(1).click();
  await expect(student.getByLabel(/Email me about new messages/)).toBeChecked();
  // a forged link is refused
  await student.goto("/unsubscribe?u=someone&k=messages&t=forged");
  await student.getByRole("button", { name: /Turn off/ }).click();
  await expect(student.getByRole("heading", { name: "That link didn't work" })).toBeVisible();
});

test("student: plans the week, a block opens its activity", async () => {
  await student.goto("/planner");
  await student.getByRole("button", { name: "Plan my week" }).click();
  const block = student.getByRole("button", { name: /Hands-on:|Drill:|Full mock interview/ }).first();
  await expect(block).toBeVisible();
  await block.click();
  await expect(student.getByRole("dialog")).toBeVisible();
  await expect(student.getByRole("button", { name: /Start now|Open the skill/ })).toBeVisible();
  await student.getByRole("button", { name: "Mark as done" }).click();
  await expect(student.getByText(/1 of \d+ done/)).toBeVisible();
});

test("mentor pauses (hidden from search) and resumes", async () => {
  await mentor.goto("/home");
  await mentor.getByRole("button", { name: "Pause" }).click();
  await expect(mentor.getByText(/You're paused/)).toBeVisible();
  await student.goto("/mentors?track=cybersecurity");
  await expect(student.getByRole("link", { name: new RegExp(MENTOR_NAME) })).toHaveCount(0);

  await mentor.getByRole("button", { name: "4 / month" }).click();
  await expect(mentor.getByText(/Up to 4 students a month/)).toBeVisible();
  await student.reload();
  const more = student.getByText(/Show \d+ more mentors?/);
  await student.getByText(/^\d+ mentors?$|close matches/).first().waitFor(); // results rendered (the test DB keeps every run's mentor)
  if (await more.isVisible()) await more.click(); // only the best 9 show before "Show more"
  await expect(student.getByRole("link", { name: new RegExp(MENTOR_NAME) })).toBeVisible();
});

test("faculty: profile → conduct → aggregate view", async ({ browser }) => {
  const faculty = await newPage(browser);
  await faculty.goto("/start");
  await choose(faculty, /faculty or staff/);
  await signUpViaForm(faculty, "Dr Lee", FACULTY, /Create account/);
  await confirmEmail(faculty, FACULTY);
  await expect(faculty.getByRole("heading", { name: "Your department and courses" })).toBeVisible();
  await faculty.getByLabel("Department").fill("College of IST");
  await faculty.getByRole("button", { name: "Continue" }).click();
  await faculty.getByRole("button", { name: "I agree" }).click();
  await expect(faculty.getByRole("heading", { name: "Where students get stuck" })).toBeVisible();
});

test("weekly reminders: cron sends once, then dedupes", async ({ request }) => {
  const auth = { authorization: "Bearer local-cron-secret" };
  expect((await request.post("/api/cron/reminders")).status()).toBe(401);
  const first = await (await request.post("/api/cron/reminders", { headers: auth })).json();
  expect(first.sent).toBeGreaterThanOrEqual(1);
  expect((await latestEmail(STUDENT, /This week|practice plan/)).text).toContain("/settings");
  const second = await (await request.post("/api/cron/reminders", { headers: auth })).json();
  expect(second.sent).toBe(0);
});

test("student deletes their data", async () => {
  await student.goto("/settings");
  await student.getByPlaceholder(/Type "delete"/).fill("delete");
  await student.getByRole("button", { name: "Delete everything" }).click();
  await expect(student).toHaveURL(/\/\?deleted=1/);
  await student.goto("/home");
  await expect(student.getByRole("link", { name: "Sign in" })).toBeVisible();
});
