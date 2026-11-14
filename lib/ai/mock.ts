/**
 * Deterministic stand-in for Gemini, used only when AI_MOCK=1 (end-to-end tests).
 * Behaves like a well-mannered model: asks questions, ends after the expected count, returns valid JSON.
 */
import type { z } from "zod";
import type { ChatMessage } from "./gemini";

const firstGapKey = (text: string) => /^- ([a-z_]+):/m.exec(text)?.[1] ?? "unknown";

/** v3 prompts: always move on to whatever the director planned next. */
function mockV3(system: string) {
  if (system.includes("This is your FIRST message")) return "Hi, I'm Dana, I lead a security operations team. We'll start with you, then a few questions. Tell me a bit about yourself.";
  if (system.includes("end the message with the exact token")) return "[[NEXT]] Thanks for your time today, that's everything I have. [END_INTERVIEW]";
  const resumeQ = /from their resume[^:]*: "([^"]+)"/.exec(system)?.[1];
  if (resumeQ) return `[[NEXT]] Thanks. ${resumeQ}`;
  if (system.includes("any questions for you about the role")) return "[[NEXT]] Thanks, that was my last question. Do you have any questions for me?";
  // ask the planned technical question verbatim, so tests can see which one the director chose
  const techQ = /ask technical question \d+ of \d+[^\n]*\n"([^"]+)"/.exec(system)?.[1];
  if (techQ) return `[[NEXT]] Okay, thanks. ${techQ}`;
  return "[[NEXT]] Okay, thanks. How would you approach this next scenario?";
}
export async function* mockStreamChat(system: string, history: ChatMessage[]) {
  if (system.includes("RIGHT NOW:")) {
    for (const word of mockV3(system).split(/(?<= )|(?<=\[\[)/)) yield word;
    return;
  }
  const total = Number(/Ask (\d+) main questions/.exec(system)?.[1] ?? 2);
  const answered = history.filter((m) => m.role === "user").length - 1; // minus the kickoff
  const reply =
    answered >= total
      ? "Thanks for your time today, that's everything I have. [END_INTERVIEW]"
      : answered === 0
        ? "Hi, thanks for joining. [[Q1]] First question: walk me through how you would investigate a suspicious login."
        : `Okay. [[Q${answered + 1}]] Question ${answered + 1}: how would you approach this next scenario?`;
  // split tags across chunks on purpose, like a real stream
  for (const word of reply.split(/(?<= )|(?<=\[\[Q)/)) yield word;
}

export async function mockText(): Promise<string> {
  return "Hi, I'm a Penn State student working on a specific gap from a mock interview. Could we do a 15-minute chat about how you learned this on the job?\n\nThanks,\nTest";
}

export async function mockObject<T extends z.ZodType>(prompt: string, schema: T): Promise<z.infer<T>> {
  const shape = Object.keys((schema as unknown as { shape: Record<string, unknown> }).shape ?? {});
  let value: unknown;
  if (shape.includes("edits")) {
    value = { edits: [] }; // fact-check: the mock report is consistent with the mock transcript
  } else if (shape.includes("problems") && shape.includes("ok")) {
    value = { ok: true, problems: [] }; // drill review
  } else if (shape.includes("issues") && shape.includes("verdict")) {
    value = { verdict: "ok", issues: [] }; // question critic
  } else if (shape.includes("primary_gap")) {
    const gap = firstGapKey(prompt);
    value = {
      review: [
        { q: 1, question: "How would you investigate a suspicious login?", you: "You said you weren't sure how to detect it.", verdict: "partial", points: [{ text: "Check the logon event IDs", hit: true }, { text: "Scope what the account did next", hit: false }], tip: "Lead with the evidence you'd check first." },
      ],
      primary_gap: gap,
      summary: "You explained your process clearly but missed key specifics. Focus on this area next.",
      strengths: ["Clear structure"],
      gap_scores: [{ gap, score: 2, evidence: "I'm not sure how to detect it." }],
      overall_readiness: 5,
      readiness_why: "Your answer on logon events pulled the score up; the detection question pulled it down.",
      pitch: { good: ["Clear about what you study"], improve: ["Mention one project you built"] },
      story: { good: [], improve: [] },
      study: [{ topic: "Windows logon event IDs", why: "You weren't sure which events show a failed login." }],
    };
  } else if (shape.includes("got_right")) {
    const score = /<answer>[\s\S]{200,}<\/answer>/.test(prompt) ? 8 : 4;
    value = { score, verdict: score >= 7 ? "Solid answer." : "Partly there.", got_right: ["Identified the main issue"], missed: ["Name the specific evidence"], feedback: "Lead with the evidence, then the action." };
  } else if (shape.includes("must_have")) {
    value = {
      title: "SOC Analyst Intern",
      company: "Example Health",
      summary: "Monitor alerts and help investigate incidents for a hospital network.",
      level: "internship",
      team: "Security Operations",
      must_have: ["Windows event logs", "networking basics"],
      nice_to_have: ["Splunk"],
      responsibilities: ["Triage alerts", "Write incident tickets"],
      track: "cybersecurity",
      weights: [{ skill: "log_analysis", weight: 3 }, { skill: "incident_response", weight: 3 }, { skill: "networking_fundamentals", weight: 2 }],
      questions: [
        { kind: "role", q: "Why do you want to work in security at a hospital?", covers: ["Patient safety", "Regulation", "Their motivation"] },
        { kind: "technical", skill: "log_analysis", topic: "Impossible-travel alert triage", q: "A nurse's account logs in from two states ten minutes apart. How would you triage that alert in our SIEM?", covers: ["Impossible travel", "Check VPN and device", "Contact the user", "Disable and escalate if not them"] },
      ],
    };
  } else if (shape.includes("ask_them")) {
    value = { company: "Example Health runs hospitals in Pennsylvania.", team: "A 24/7 security operations team.", process: "A recruiter call, then a technical interview.", prepare: ["Windows logon events", "How you'd triage an alert"], ask_them: ["What does a first week look like?"] };
  } else if (shape.includes("comfort")) {
    value = { summary: "A third-year IST student aiming for a security internship.", studies: "IST, third year", level: "beginner", interests: ["networking"], projects: [{ name: "Home lab", what: "a small Windows lab with logging" }], goals: "a summer internship", comfort: "steady", tips: "Start with basics and let them think out loud." };
  } else if (shape.includes("parsed") && shape.includes("questions")) {
    value = {
      parsed: { name: "Sam Student", education: [{ school: "Penn State", degree: "B.S. IST", dates: "2027" }], experience: [{ role: "IT Help Desk", org: "Penn State ITS", dates: "2025-present", bullets: ["Helped users"] }], projects: [{ name: "Campus Wi-Fi monitor", tech: ["Python", "Grafana"], bullets: ["Built a dashboard"] }], skills: ["Python", "Linux"] },
      review: {
        score: 6,
        verdict: "Your resume shows real hands-on work but undersells the impact.",
        strengths: ["A real project with a clear stack"],
        fixes: [{ issue: "Bullets describe duties, not results", suggestion: "Start with an action verb and end with the outcome" }],
        rewrites: [{ before: "Helped users", after: "Resolved [number] tickets a week for students and staff" }],
        fit: [{ track: "cybersecurity", score: 6, missing: ["SIEM", "incident response"] }, { track: "software_engineering", score: 5, missing: ["testing", "git"] }],
      },
      questions: [
        { track: "any", kind: "project", q: "I saw you built a campus Wi-Fi monitor. Walk me through how it works.", covers: ["What it does", "Their part", "A hard decision", "The result"] },
        { track: "any", kind: "experience", q: "At the help desk, what's a tricky ticket you solved?", covers: ["The problem", "Steps taken", "How they communicated", "Outcome"] },
      ],
    };
  } else if (shape.includes("hit") && shape.includes("evidence")) {
    value = { verdict: "partial", hit: [], missed: [], score: 3, evidence: "Mock note." };
  } else if (shape.includes("rubric")) {
    value = {
      title: `Mock drill ${Date.now() % 10000}`,
      scenario: "A practice scenario generated for testing.",
      artifact: ["line one of the artifact", "line two of the artifact"],
      task: "1) What happened? 2) What would you do next?",
      rubric: ["Identifies what happened", "Proposes a reasonable next step", "Explains why"],
    };
  } else {
    throw new Error(`mockObject: unknown schema ${shape.join(",")}`);
  }
  return schema.parse(value);
}
