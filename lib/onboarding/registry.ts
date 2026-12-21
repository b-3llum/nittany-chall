/**
 * Onboarding step registry. The step queue is DERIVED from answers + context, never stored as an index.
 * Pure module: no React, no DB. Unit-tested in registry.test.ts.
 */

export type Answers = {
  role?: "student" | "mentor" | "faculty";
  trackId?: string;
  introSeen?: boolean;
  year?: "first" | "second" | "third" | "fourth" | "grad" | "recent_grad";
  goal?: "internship" | "full_time" | "switching";
  timeline?: "two_weeks" | "semester" | "later" | "none";
  experience?: "never" | "some" | "many";
  pledge?: 0 | 1 | 2 | 3; // 0 = not now
  miniSessionId?: string;
  miniReportSeen?: boolean;
  reminders?: "on" | "off";
  // mentor
  mentorProfileDone?: boolean;
  mentorExpertiseDone?: boolean;
  mentorAvailabilityDone?: boolean;
  // faculty
  facultyProfileDone?: boolean;
  conductAccepted?: boolean;
};

export type Ctx = { signedIn: boolean };

export type StepKind = "choice" | "info" | "interview" | "reward" | "auth" | "permission" | "form" | "done";

export type Option = { value: string | number; label: string; sub?: string; icon?: string };

export type Step = {
  id: string;
  kind: StepKind;
  writes?: keyof Answers;
  /** Is this step part of the queue for this user? */
  eligible: (a: Answers, c: Ctx) => boolean;
  /** Has the user satisfied this step? */
  done: (a: Answers, c: Ctx) => boolean;
  /** Answers cleared when this step's answer changes. */
  invalidates?: (keyof Answers)[];
  /** Counted in the "N quick questions" promise. */
  isQuickQuestion?: boolean;
  /** Back navigation allowed from this step. */
  back?: boolean;
  copy: { headline: string; sub?: string; cta?: string; decline?: string };
  options?: Option[];
};

const isStudent = (a: Answers) => a.role === "student";
const isMentor = (a: Answers) => a.role === "mentor";
const isFaculty = (a: Answers) => a.role === "faculty";
const has = (k: keyof Answers) => (a: Answers) => a[k] !== undefined;

export const QUICK_QUESTION_COUNT = 5;

export const REGISTRY: Step[] = [
  {
    id: "role",
    kind: "choice",
    writes: "role",
    eligible: () => true,
    done: has("role"),
    invalidates: ["trackId", "year", "goal", "timeline", "experience", "pledge"],
    back: false,
    copy: { headline: "Who are you joining as?" },
    options: [
      { value: "student", label: "I'm a student", sub: "Practice interviews and close your gaps", icon: "🎓" },
      { value: "mentor", label: "I want to mentor", sub: "Alumni and volunteers helping students", icon: "🤝" },
      { value: "faculty", label: "I'm faculty or staff", sub: "See where your students need help", icon: "🏛️" },
    ],
  },
  {
    id: "track",
    kind: "choice",
    writes: "trackId",
    eligible: isStudent,
    done: has("trackId"),
    invalidates: ["miniSessionId", "miniReportSeen"],
    back: true,
    copy: { headline: "What role are you preparing for?", sub: "You can switch anytime." },
    options: [], // filled from TRACKS at render time
  },
  {
    id: "intro",
    kind: "info",
    writes: "introSeen",
    eligible: isStudent,
    done: (a) => a.introSeen === true,
    back: true,
    copy: {
      headline: `${QUICK_QUESTION_COUNT} quick questions, then a 3-minute mock interview.`,
      sub: "Your answers set how tough the interviewer is and what your plan looks like.",
      cta: "Let's go",
    },
  },
  {
    id: "year",
    kind: "choice",
    writes: "year",
    eligible: isStudent,
    done: has("year"),
    isQuickQuestion: true,
    back: true,
    copy: { headline: "Where are you in school?" },
    options: [
      { value: "first", label: "First year" },
      { value: "second", label: "Second year" },
      { value: "third", label: "Third year" },
      { value: "fourth", label: "Fourth year or later" },
      { value: "grad", label: "Graduate student" },
      { value: "recent_grad", label: "Recently graduated" },
    ],
  },
  {
    id: "goal",
    kind: "choice",
    writes: "goal",
    eligible: isStudent,
    done: has("goal"),
    isQuickQuestion: true,
    back: true,
    copy: { headline: "What are you going for?" },
    options: [
      { value: "internship", label: "An internship", icon: "🧭" },
      { value: "full_time", label: "My first full-time job", icon: "💼" },
      { value: "switching", label: "Switching into this field", icon: "🔀" },
    ],
  },
  {
    id: "timeline",
    kind: "choice",
    writes: "timeline",
    eligible: isStudent,
    done: has("timeline"),
    isQuickQuestion: true,
    back: true,
    copy: { headline: "When is your next interview?" },
    options: [
      { value: "two_weeks", label: "Within 2 weeks", sub: "Let's get you ready fast" },
      { value: "semester", label: "This semester" },
      { value: "later", label: "Later this year" },
      { value: "none", label: "Nothing scheduled yet" },
    ],
  },
  {
    id: "experience",
    kind: "choice",
    writes: "experience",
    eligible: isStudent,
    done: has("experience"),
    isQuickQuestion: true,
    back: true,
    copy: { headline: "How many technical interviews have you done?" },
    options: [
      { value: "never", label: "None yet", sub: "We'll keep the questions plain-spoken" },
      { value: "some", label: "A few" },
      { value: "many", label: "Plenty", sub: "We won't go easy on you" },
    ],
  },
  {
    id: "pledge",
    kind: "choice",
    writes: "pledge",
    eligible: isStudent,
    done: has("pledge"),
    isQuickQuestion: true,
    back: true,
    copy: { headline: "How often will you practice?", sub: "A small, steady habit beats a cram session.", decline: "Not right now" },
    options: [
      { value: 1, label: "Once a week", sub: "Steady" },
      { value: 2, label: "Twice a week", sub: "Serious" },
      { value: 3, label: "Three times a week", sub: "Intense" },
    ],
  },
  {
    id: "ready",
    kind: "info",
    eligible: isStudent,
    done: (a) => a.miniSessionId !== undefined,
    back: false,
    copy: {
      headline: "Your mock interview takes about 3 minutes.",
      sub: "Two questions, answered out loud. We'll ask for your microphone next. You can type instead if you prefer.",
      cta: "Start interview",
    },
  },
  {
    id: "mini",
    kind: "interview",
    writes: "miniSessionId",
    eligible: isStudent,
    done: (a) => a.miniReportSeen === true,
    back: false,
    copy: { headline: "Mock interview" },
  },
  {
    id: "save",
    kind: "auth",
    eligible: (a, c) => isStudent(a) && !c.signedIn,
    done: (_a, c) => c.signedIn,
    back: false,
    copy: {
      headline: "Save your report",
      sub: "Create a free account to keep your results, unlock the hands-on exercise, and track your progress.",
      decline: "Maybe later",
    },
  },
  {
    id: "reminders",
    kind: "permission",
    writes: "reminders",
    eligible: (a, c) => isStudent(a) && c.signedIn && a.pledge !== undefined && a.pledge > 0,
    done: has("reminders"),
    back: false,
    copy: {
      headline: "Want a weekly nudge?",
      sub: "One short email on your practice days. Turn it off anytime.",
      cta: "Yes, remind me",
      decline: "Not now",
    },
  },
  // ── mentor path ──
  {
    id: "mentor_account",
    kind: "auth",
    eligible: (a, c) => isMentor(a) && !c.signedIn,
    done: (_a, c) => c.signedIn,
    back: true,
    copy: { headline: "Create your mentor account", sub: "Takes 4 minutes. You choose how many students you help each month." },
  },
  {
    id: "mentor_profile",
    kind: "form",
    writes: "mentorProfileDone",
    eligible: isMentor,
    done: (a) => a.mentorProfileDone === true,
    back: false,
    copy: { headline: "Tell students who you are" },
  },
  {
    id: "mentor_expertise",
    kind: "form",
    writes: "mentorExpertiseDone",
    eligible: isMentor,
    done: (a) => a.mentorExpertiseDone === true,
    back: true,
    copy: { headline: "What can you help with?", sub: "Pick the areas you'd be comfortable explaining." },
  },
  {
    id: "mentor_availability",
    kind: "form",
    writes: "mentorAvailabilityDone",
    eligible: isMentor,
    done: (a) => a.mentorAvailabilityDone === true,
    back: true,
    copy: { headline: "How many students per month?", sub: "Each request is about a 15-minute chat. We never go over your limit." },
  },
  // ── faculty path ──
  {
    id: "faculty_account",
    kind: "auth",
    eligible: (a, c) => isFaculty(a) && !c.signedIn,
    done: (_a, c) => c.signedIn,
    back: true,
    copy: { headline: "Create your faculty account" },
  },
  {
    id: "faculty_profile",
    kind: "form",
    writes: "facultyProfileDone",
    eligible: isFaculty,
    done: (a) => a.facultyProfileDone === true,
    back: false,
    copy: { headline: "Your department and courses" },
  },
  // ── shared ──
  {
    id: "conduct",
    kind: "form",
    writes: "conductAccepted",
    eligible: (a) => isMentor(a) || isFaculty(a),
    done: (a) => a.conductAccepted === true,
    back: true,
    copy: { headline: "Our code of conduct", cta: "I agree" },
  },
  {
    id: "done",
    kind: "done",
    eligible: () => true,
    done: () => false,
    back: false,
    copy: { headline: "You're all set." },
  },
];

export const STEP_BY_ID = Object.fromEntries(REGISTRY.map((s) => [s.id, s])) as Record<string, Step>;

export function buildQueue(a: Answers, c: Ctx): Step[] {
  return REGISTRY.filter((s) => s.eligible(a, c));
}

/** First eligible step that isn't done. Optional steps the user declined count as done via their written answer. */
export function nextStep(a: Answers, c: Ctx, skipped: string[] = []): Step {
  return buildQueue(a, c).find((s) => !s.done(a, c) && !skipped.includes(s.id)) ?? STEP_BY_ID.done;
}

/** Progress 0..1 across the user's own queue (no step numbers shown). */
export function progress(a: Answers, c: Ctx, skipped: string[] = []): number {
  const q = buildQueue(a, c).filter((s) => s.kind !== "done");
  if (q.length === 0) return 1;
  const finished = q.filter((s) => s.done(a, c) || skipped.includes(s.id)).length;
  return finished / q.length;
}

/** Applies an answer and clears dependents if it changed. */
export function applyAnswer(a: Answers, stepId: string, value: unknown): Answers {
  const step = STEP_BY_ID[stepId];
  if (!step?.writes) return a;
  const changed = a[step.writes] !== value;
  const next: Answers = { ...a, [step.writes]: value };
  if (changed) for (const k of step.invalidates ?? []) delete next[k];
  return next;
}

/**
 * Steps a user can be taken back into: real decisions they can change. Not info screens (back lands on a decision),
 * nor the interview, sign-up or permission asks, which can't be redone. Separate from `back`, which is about leaving.
 */
const reopenable = (s: Step) => s.kind === "choice" || s.kind === "form";

/** Previous step in the queue to go back into, or null when this step has no back button. */
export function previousStep(a: Answers, c: Ctx, currentId: string): Step | null {
  const q = buildQueue(a, c);
  const i = q.findIndex((s) => s.id === currentId);
  if (i <= 0 || !STEP_BY_ID[currentId].back) return null;
  for (let j = i - 1; j >= 0; j--) if (reopenable(q[j])) return q[j];
  return null;
}

/**
 * The step /start shows for ?step=: the requested one when it's an earlier (or the current) decision in this user's
 * queue, else the next step. Never jumps ahead.
 */
export function stepToShow(a: Answers, c: Ctx, skipped: string[], requested?: string): Step {
  const next = nextStep(a, c, skipped);
  const req = requested ? STEP_BY_ID[requested] : undefined;
  if (!req || !reopenable(req)) return next;
  const q = buildQueue(a, c);
  const reqIdx = q.findIndex((s) => s.id === req.id);
  return reqIdx !== -1 && reqIdx <= q.findIndex((s) => s.id === next.id) ? req : next;
}
