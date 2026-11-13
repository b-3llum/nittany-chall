// Fills an EXISTING student account with a realistic month of activity for the demo video.
// It never creates accounts. Output is SQL, so it can be reviewed, then applied to any database:
//   node scripts/seed-demo.mjs demo@example.com > demo.sql
// Re-running replaces the previous demo data for that account (sessions marked with a "demo-" id prefix).
import { readFileSync } from "node:fs";

const email = process.argv[2];
if (!email || !email.includes("@")) {
  console.error("usage: node scripts/seed-demo.mjs <existing-account-email>");
  process.exit(1);
}

const track = JSON.parse(readFileSync(new URL("../content/tracks/cybersecurity.json", import.meta.url), "utf8"));
const bank = JSON.parse(readFileSync(new URL("../content/questions/cybersecurity.json", import.meta.url), "utf8"));
const q = (id) => Object.entries(bank).flatMap(([gap, qs]) => qs.map((x) => ({ ...x, gap }))).find((x) => x.id === id);

const s = (v) => (v == null ? "NULL" : `'${String(v).replaceAll("\\", "\\\\").replaceAll("'", "''")}'`);
const j = (v) => s(JSON.stringify(v));
const DAY = 86400000;
const at = (daysAgo, hour = 19, min = 0) => {
  const d = new Date(Date.now() - daysAgo * DAY);
  d.setUTCHours(hour + 5, min, 0, 0); // ~local evening in State College (UTC-5)
  return d.toISOString().slice(0, 23).replace("T", " ");
};
const out = [];
const sql = (x) => out.push(x.trim() + ";");

sql(`SET @uid = (SELECT id FROM user WHERE email = ${s(email)} AND role = 'student')`);
// Stop if the account doesn't exist or isn't a student: the 2-row subquery raises an error, which aborts the batch.
sql(`SELECT IF(@uid IS NULL, (SELECT 1 FROM (SELECT 1 UNION SELECT 2) x), 'ok') AS account_check`);

// clean previous demo rows for this user
sql(`DELETE FROM attempts WHERE user_id = @uid AND id LIKE 'demo-%'`);
sql(`DELETE FROM plan_items WHERE user_id = @uid AND id LIKE 'demo-%'`);
sql(`DELETE FROM interview_sessions WHERE user_id = @uid AND id LIKE 'demo-%'`); // cascades turns, diagnoses

// The onboarding mini interview (taken at sign-up) becomes the start of the story, four weeks ago.
sql(`UPDATE interview_sessions SET created_at = ${s(at(28, 18, 30))}, ended_at = ${s(at(28, 18, 36))}
     WHERE user_id = @uid AND mode = 'mini' AND id NOT LIKE 'demo-%'`);

sql(`INSERT INTO student_prefs (user_id, track_id, goal, timeline, experience, pledge, reminders, faculty_share)
     VALUES (@uid, 'cybersecurity', 'internship', 'month', 'some', 3, 'on', 0)
     ON DUPLICATE KEY UPDATE track_id = 'cybersecurity', pledge = 3`);

// curated exercises must exist for attempts to reference them
for (const e of track.exercises)
  sql(`INSERT IGNORE INTO exercises (id, track_id, gap_key, title, body, source) VALUES
       (${s(e.id)}, 'cybersecurity', ${s(e.gap)}, ${s(e.title)}, ${j({ scenario: e.scenario, artifact: e.artifact, task: e.task, rubric: e.rubric })}, 'curated')`);

/* Five interviews over four weeks: readiness 4 → 8 as the student closes gaps. */
const interviews = [
  { days: 26, readiness: 4, primary: "log_analysis", plan: ["log-1", "net-1", "ir-2", "phish-1"], scores: { log_analysis: 2, networking_fundamentals: 3, incident_response: 3, phishing_analysis: 3 } },
  { days: 20, readiness: 5, primary: "log_analysis", plan: ["log-3", "siem-1", "web-2", "ir-3"], scores: { log_analysis: 2, siem_detection: 3, web_attacks: 4, incident_response: 3 } },
  { days: 13, readiness: 6, primary: "siem_detection", plan: ["log-2", "siem-4", "ad-2", "mitre-1"], scores: { log_analysis: 4, siem_detection: 2, active_directory: 3, threat_frameworks: 4 } },
  { days: 7, readiness: 7, primary: "active_directory", plan: ["siem-5", "ad-1", "phish-3", "net-4"], scores: { siem_detection: 4, active_directory: 3, phishing_analysis: 4, networking_fundamentals: 4 } },
  { days: 2, readiness: 8, primary: "active_directory", plan: ["log-6", "ad-6", "ir-1", "web-3"], scores: { log_analysis: 5, active_directory: 3, incident_response: 4, web_attacks: 4 } },
];

// Answers get more specific over time (score 2 → vague, 5 → precise).
// The answer key points are noun phrases, so quote them as "the key things" rather than splicing into a sentence.
const answerFor = (question, score) => {
  const pts = question.covers.map((p) => p.replace(/\.$/, ""));
  if (score <= 2) return `Um, I think I'd look at the logs first and, like, see if anything looks off. Then I'd probably escalate it to someone senior. I'm not totally sure which specific events I'd check.`;
  if (score === 3) return `Okay, so the main thing I'd focus on is this: ${pts[0]}. After that I'd try to figure out the scope, basically who else is affected, and then escalate and document what I found.`;
  return `I'd break it into steps. One: ${pts[0]}. Two: ${pts[1]}. Three: ${pts[2]}. And I'd write it all up in the ticket so the next shift has the timeline.`;
};
const evidence = { 2: "I'm not totally sure which specific events I'd check.", 3: "Named the first step but stayed general on scope.", 4: "Walked through the right steps in order.", 5: "Precise: named the exact events and the follow-up." };

interviews.forEach((iv, n) => {
  const sid = `demo-${n + 1}-${Date.now().toString(36)}`;
  const plan = iv.plan.map(q);
  const start = at(iv.days, 19, 0);
  sql(`INSERT INTO interview_sessions (id, user_id, anon_id, track_id, mode, status, settings, created_at, ended_at) VALUES
       (${s(sid)}, @uid, NULL, 'cybersecurity', 'full', 'diagnosed', ${j({ length: 4, level: n < 2 ? 1 : 2, focus: null, plan: iv.plan })}, ${s(start)}, ${s(at(iv.days, 19, 14))})`);
  let idx = 0;
  const review = [];
  plan.forEach((question, k) => {
    const score = iv.scores[question.gap] ?? 3;
    const intro = k === 0 ? "Hi, thanks for joining. I'm Dana, I lead a SOC team. Let's dive in. " : score >= 4 ? "Good, that's the right order. " : "Okay, thanks. ";
    sql(`INSERT INTO interview_turns (session_id, idx, speaker, text, via_voice, meta, created_at) VALUES
         (${s(sid)}, ${idx++}, 'interviewer', ${s(intro + question.q)}, 0, ${j({ q: k + 1, qid: question.id, gap: question.gap })}, ${s(at(iv.days, 19, k * 3))})`);
    const ans = answerFor(question, score);
    const words = ans.split(/\s+/).length;
    const wpm = 128 + n * 6 - (score <= 2 ? 25 : 0);
    sql(`INSERT INTO interview_turns (session_id, idx, speaker, text, via_voice, meta, created_at) VALUES
         (${s(sid)}, ${idx++}, 'candidate', ${s(ans)}, 1, ${j({ ms: Math.round((words / wpm) * 60000) })}, ${s(at(iv.days, 19, k * 3 + 2))})`);
    const hits = Math.max(1, Math.min(question.covers.length, score - 1));
    review.push({
      q: k + 1,
      qid: question.id,
      gap: question.gap,
      question: question.q,
      you: score <= 2 ? "You said you'd check the logs and escalate, without naming specific evidence." : score === 3 ? "You named a sensible first step but stayed general after that." : "You walked through the key steps in a clear order.",
      verdict: score >= 4 ? "strong" : score === 3 ? "partial" : "missed",
      points: question.covers.map((t, i) => ({ text: t, hit: i < hits })),
      tip: score >= 4 ? "Keep leading with the evidence, then the action." : "Name the exact evidence you'd look at first, then say what it would tell you.",
    });
  });
  sql(`INSERT INTO interview_turns (session_id, idx, speaker, text, via_voice, meta, created_at) VALUES
       (${s(sid)}, ${idx++}, 'interviewer', 'Thanks, that''s everything I have. You''ll see your results next.', 0, NULL, ${s(at(iv.days, 19, 14))})`);
  const gapScores = Object.entries(iv.scores).map(([gap, score]) => ({ gap, score, evidence: evidence[score] }));
  const strengths = n < 2 ? ["Stayed calm and structured"] : ["Clear, ordered steps", "Thinks about scope before acting", n > 3 ? "Precise with Windows event IDs" : "Documents for the next shift"];
  sql(`INSERT INTO diagnoses (session_id, primary_gap, readiness, summary, strengths, gap_scores, review, created_at) VALUES
       (${s(sid)}, ${s(iv.primary)}, ${iv.readiness},
        ${s(`You're ${iv.readiness >= 7 ? "close to interview-ready" : "building a solid base"}. Your weakest area today is ${track.gaps[iv.primary].concept_name.toLowerCase()}: you know the general process but need to name specific evidence and next steps.`)},
        ${j(strengths)}, ${j(gapScores)}, ${j(review)}, ${s(at(iv.days, 19, 15))})`);
});

/* Hands-on attempts: scores climb on the skills they practiced. */
const attempts = [
  [24, "cyber-log-01", 4], [22, "cyber-log-01", 6], [17, "cyber-log-01", 8],
  [12, "cyber-siem-01", 5], [9, "cyber-siem-01", 7], [6, "cyber-ad-01", 4], [3, "cyber-ad-01", 6], [1, "cyber-phish-01", 8],
];
attempts.forEach(([days, ex, score], k) => {
  const e = track.exercises.find((x) => x.id === ex);
  sql(`INSERT INTO attempts (id, user_id, anon_id, exercise_id, session_id, answer, score, grade, created_at) VALUES
       (${s(`demo-a${k}-${Date.now().toString(36)}`)}, @uid, NULL, ${s(ex)}, NULL,
        ${s(`My read of "${e.title}": ${e.rubric.slice(0, Math.max(1, Math.round(score / 3))).join("; ")}.`)}, ${score},
        ${j({ verdict: score >= 7 ? "Solid, specific answer." : "On the right track, missing specifics.", gotRight: e.rubric.slice(0, Math.max(1, Math.round(score / 3))), missed: e.rubric.slice(Math.max(1, Math.round(score / 3))), feedback: "Lead with the evidence, then the action and why." })},
        ${s(at(days, 20, 10))})`);
});

/* This week's plan: three 7 PM blocks, the first two done. */
const monday = new Date();
monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
const block = (dayOffset) => {
  const d = new Date(monday);
  d.setUTCDate(d.getUTCDate() + dayOffset);
  d.setUTCHours(23, 0, 0, 0); // 6 PM Eastern (7 PM in summer)
  return d;
};
const items = [
  [0, "drill", "Drill: Active Directory & Kerberos Attacks", "active_directory", 30, true],
  [2, "exercise", "Hands-on: Ticket storm", "active_directory", 45, true],
  [4, "interview", "Full mock interview", null, 45, false],
  [5, "mentor", "Chat with a mentor about Kerberos detections", "active_directory", 15, false],
];
items.forEach(([d, kind, title, gap, dur, done], k) => {
  const start = block(d);
  const iso = start.toISOString().slice(0, 23).replace("T", " ");
  sql(`INSERT INTO plan_items (id, user_id, kind, title, track_id, gap_key, starts_at, duration_min, done_at) VALUES
       (${s(`demo-p${k}-${Date.now().toString(36)}`)}, @uid, ${s(kind)}, ${s(title)}, 'cybersecurity', ${s(gap)}, ${s(iso)}, ${dur}, ${done && start < new Date() ? s(iso) : "NULL"})`);
});

console.log(out.join("\n"));
