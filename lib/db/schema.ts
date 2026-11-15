import {
  boolean,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

const id = (name = "id") => varchar(name, { length: 64 });
const createdAt = () => timestamp("created_at", { fsp: 3 }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { fsp: 3 }).notNull().defaultNow().$onUpdate(() => new Date());

export const ROLES = ["student", "mentor", "faculty", "admin"] as const;
export type Role = (typeof ROLES)[number];

/* ───────────── Auth (Better Auth core tables) ───────────── */

export const user = mysqlTable("user", {
  id: id().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: mysqlEnum("role", ROLES).notNull().default("student"),
  status: mysqlEnum("status", ["active", "pending", "suspended"]).notNull().default("active"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = mysqlTable(
  "session",
  {
    id: id().primaryKey(),
    expiresAt: timestamp("expires_at", { fsp: 3 }).notNull(),
    token: varchar("token", { length: 255 }).notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: id("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = mysqlTable(
  "account",
  {
    id: id().primaryKey(),
    accountId: varchar("account_id", { length: 255 }).notNull(),
    providerId: varchar("provider_id", { length: 64 }).notNull(),
    userId: id("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { fsp: 3 }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { fsp: 3 }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = mysqlTable(
  "verification",
  {
    id: id().primaryKey(),
    identifier: varchar("identifier", { length: 255 }).notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { fsp: 3 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/* ───────────── Profiles ───────────── */

export const profiles = mysqlTable("profiles", {
  userId: id("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  headline: varchar("headline", { length: 160 }),
  psuProgram: varchar("psu_program", { length: 160 }),
  gradYear: int("grad_year"),
  year: varchar("year", { length: 24 }),
  linkedinUrl: varchar("linkedin_url", { length: 255 }),
  bio: text("bio"),
  visibility: mysqlEnum("visibility", ["psu", "private"]).notNull().default("psu"),
  conductAcceptedAt: timestamp("conduct_accepted_at", { fsp: 3 }),
  updatedAt: updatedAt(),
});

export const studentPrefs = mysqlTable("student_prefs", {
  userId: id("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  trackId: varchar("track_id", { length: 48 }),
  goal: varchar("goal", { length: 24 }),
  timeline: varchar("timeline", { length: 24 }),
  experience: varchar("experience", { length: 24 }),
  pledge: int("pledge"), // sessions per week; null = not now
  reminders: mysqlEnum("reminders", ["on", "off", "unasked"]).notNull().default("unasked"),
  facultyShare: boolean("faculty_share").notNull().default(false),
  updatedAt: updatedAt(),
});

export const mentorProfiles = mysqlTable("mentor_profiles", {
  userId: id("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 120 }).notNull(),
  company: varchar("company", { length: 120 }).notNull(),
  kind: mysqlEnum("kind", ["alum", "faculty", "volunteer"]).notNull(),
  monthlyCap: int("monthly_cap").notNull().default(2),
  approvedAt: timestamp("approved_at", { fsp: 3 }),
  approvedBy: id("approved_by"),
  responseMinutesAvg: int("response_minutes_avg"),
  ratingSum: int("rating_sum").notNull().default(0),
  ratingCount: int("rating_count").notNull().default(0),
  createdAt: createdAt(),
});

export const mentorExpertise = mysqlTable(
  "mentor_expertise",
  {
    userId: id("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    trackId: varchar("track_id", { length: 48 }).notNull(),
    gapKey: varchar("gap_key", { length: 64 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.trackId, t.gapKey] }), index("expertise_gap_idx").on(t.trackId, t.gapKey)],
);

export const facultyProfiles = mysqlTable("faculty_profiles", {
  userId: id("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  department: varchar("department", { length: 160 }).notNull(),
  courses: json("courses").$type<string[]>().notNull(),
});

/* ───────────── Onboarding (anonymous-first, claimed on sign-up) ───────────── */

export const onboardingState = mysqlTable("onboarding_state", {
  anonId: id("anon_id").primaryKey(),
  userId: id("user_id"),
  answers: json("answers").$type<Record<string, unknown>>().notNull(),
  completedSteps: json("completed_steps").$type<string[]>().notNull(),
  status: mysqlEnum("status", ["in_progress", "awaiting_auth", "complete"]).notNull().default("in_progress"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ───────────── Interviews & practice ───────────── */

export const interviewSessions = mysqlTable(
  "interview_sessions",
  {
    id: id().primaryKey(),
    userId: id("user_id"),
    anonId: id("anon_id"),
    trackId: varchar("track_id", { length: 48 }).notNull(),
    mode: mysqlEnum("mode", ["mini", "full"]).notNull(),
    status: mysqlEnum("status", ["active", "ended", "diagnosed"]).notNull().default("active"),
    /** Chosen length/difficulty/focus, and the planned question ids (set when the interview starts). */
    settings: json("settings").$type<SessionSettings>(),
    startedAt: createdAt(),
    endedAt: timestamp("ended_at", { fsp: 3 }),
  },
  (t) => [index("is_user_idx").on(t.userId), index("is_anon_idx").on(t.anonId)],
);

export const interviewTurns = mysqlTable(
  "interview_turns",
  {
    id: int("id").autoincrement().primaryKey(),
    sessionId: id("session_id").notNull().references(() => interviewSessions.id, { onDelete: "cascade" }),
    idx: int("idx").notNull(),
    speaker: mysqlEnum("speaker", ["interviewer", "candidate"]).notNull(),
    text: text("text").notNull(),
    viaVoice: boolean("via_voice").notNull().default(false),
    /** Interviewer turns: which planned question this opened. Candidate turns: speaking time for voice answers. */
    meta: json("meta").$type<TurnMeta>(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("turn_idx").on(t.sessionId, t.idx)],
);

export const diagnoses = mysqlTable("diagnoses", {
  sessionId: id("session_id").primaryKey().references(() => interviewSessions.id, { onDelete: "cascade" }),
  primaryGap: varchar("primary_gap", { length: 64 }).notNull(),
  readiness: int("readiness").notNull(),
  summary: text("summary").notNull(),
  strengths: json("strengths").$type<string[]>().notNull(),
  gapScores: json("gap_scores").$type<{ gap: string; score: number; evidence: string }[]>().notNull(),
  /** Question-by-question review: what a strong answer covers and which points the candidate hit. */
  review: json("review").$type<QuestionReview[]>(),
  /** v3: feedback on the warm-up pitch and the background story, and what to study next */
  extras: json("extras").$type<DiagnosisExtras>(),
  createdAt: createdAt(),
});

export type DiagnosisExtras = {
  pitch?: { good: string[]; improve: string[] };
  story?: { good: string[]; improve: string[] };
  study?: { topic: string; why: string }[];
  /** what set the readiness score (answers that pulled it up and down) */
  why?: string;
  /** the transcript fact-check ran: how many claims it corrected or removed */
  checked?: number;
};

export type SessionSettings = {
  length: number;
  level: 1 | 2 | 3;
  focus?: string | null;
  /** "internship": plain-English basics, high-level answers count, graded against an intern bar */
  style?: "internship" | "standard";
  /** v2: question ids fixed at the start. v3 keeps the skills order in `gaps` and picks questions as it goes. */
  plan?: string[];
  /** 3 = warm-up → background → adaptive technical → close */
  flow?: 3;
  gaps?: string[];
  /** the job posting this interview practices for, if any */
  jobId?: string;
  job?: { title: string; company: string };
  /** background questions for this interview (resume, job or behavioral) */
  background?: { id: string; q: string; covers: string[] }[];
  /** technical questions written for this interview (e.g. from a job posting), asked before bank questions on their skill */
  /** `topic`: the posting's own name for the skill (the track skill in `gap` is only the closest practice area) */
  custom?: { id: string; gap: string; level: 1 | 2 | 3; q: string; covers: string[]; topic?: string }[];
  seen?: string[];
};
export type TurnMeta = {
  q?: number;
  qid?: string;
  gap?: string;
  ms?: number;
  /** v3 flow, interviewer turns: which stage this message belongs to, and whether it opened a new item */
  stage?: "warmup" | "background" | "technical" | "close";
  opens?: boolean;
  /** difficulty of the technical question opened here (1-3) */
  level?: number;
  /** the interviewer gave a nudge toward the answer in this message */
  hint?: boolean;
  /** On a candidate turn: the background note-taker's read on the question it answers. */
  note?: { q: number; verdict: "strong" | "partial" | "missed"; hit: string[]; missed: string[]; score: number; evidence: string };
};
export type QuestionReview = {
  q: number;
  qid?: string;
  gap: string;
  question: string;
  you: string;
  verdict: "strong" | "partial" | "missed";
  points: { text: string; hit: boolean }[];
  tip: string;
};

export const exercises = mysqlTable(
  "exercises",
  {
    id: id().primaryKey(),
    trackId: varchar("track_id", { length: 48 }).notNull(),
    gapKey: varchar("gap_key", { length: 64 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    body: json("body").$type<{ scenario: string; artifact: string[]; task: string; rubric: string[] }>().notNull(),
    source: mysqlEnum("source", ["curated", "generated"]).notNull(),
    /** Generated drills are written ahead of time; null means still in stock (never handed to anyone). */
    servedAt: timestamp("served_at", { fsp: 3 }),
    createdAt: createdAt(),
  },
  (t) => [index("ex_gap_idx").on(t.trackId, t.gapKey)],
);

export const attempts = mysqlTable(
  "attempts",
  {
    id: id().primaryKey(),
    userId: id("user_id"),
    anonId: id("anon_id"),
    exerciseId: id("exercise_id").notNull().references(() => exercises.id),
    sessionId: id("session_id"),
    answer: text("answer").notNull(),
    score: int("score").notNull(),
    grade: json("grade").$type<{ verdict: string; gotRight: string[]; missed: string[]; feedback: string }>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("attempt_user_idx").on(t.userId, t.createdAt)],
);

/* ───────────── Network ───────────── */

export const connectionRequests = mysqlTable(
  "connection_requests",
  {
    id: id().primaryKey(),
    studentId: id("student_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    mentorId: id("mentor_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    gapKey: varchar("gap_key", { length: 64 }),
    message: text("message").notNull(),
    status: mysqlEnum("status", ["pending", "accepted", "declined", "expired"]).notNull().default("pending"),
    createdAt: createdAt(),
    respondedAt: timestamp("responded_at", { fsp: 3 }),
  },
  (t) => [index("cr_mentor_idx").on(t.mentorId, t.status), index("cr_student_idx").on(t.studentId)],
);

export const ratings = mysqlTable("ratings", {
  id: id().primaryKey(),
  requestId: id("request_id").notNull().references(() => connectionRequests.id, { onDelete: "cascade" }),
  raterId: id("rater_id").notNull(),
  stars: int("stars").notNull(),
  comment: text("comment"),
  createdAt: createdAt(),
});

/** Tester feedback, asked once per report. */
export const feedback = mysqlTable(
  "feedback",
  {
    id: id().primaryKey(),
    userId: id("user_id"),
    anonId: id("anon_id"),
    sessionId: id("session_id").references(() => interviewSessions.id, { onDelete: "cascade" }),
    /** 1-5: how useful was this */
    useful: int("useful").notNull(),
    /** did the #1 gap feel right */
    gapRight: mysqlEnum("gap_right", ["yes", "partly", "no"]).notNull(),
    /** 0-10 likelihood to recommend */
    recommend: int("recommend").notNull(),
    /** what helped most */
    best: varchar("best", { length: 32 }),
    comment: text("comment"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("fb_session_idx").on(t.sessionId, t.userId, t.anonId)],
);

export const reports = mysqlTable("reports", {
  id: id().primaryKey(),
  reporterId: id("reporter_id").notNull(),
  targetUserId: id("target_user_id").notNull(),
  reason: text("reason").notNull(),
  status: mysqlEnum("status", ["open", "resolved"]).notNull().default("open"),
  createdAt: createdAt(),
});

/** Messages inside an accepted (or pending) mentor request: the request's own message is the thread opener. */
export const messages = mysqlTable(
  "messages",
  {
    id: id().primaryKey(),
    requestId: id("request_id").notNull().references(() => connectionRequests.id, { onDelete: "cascade" }),
    senderId: id("sender_id").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
    readAt: timestamp("read_at", { fsp: 3 }),
  },
  (t) => [index("msg_req_idx").on(t.requestId, t.createdAt)],
);

/** Email notification choices (every role). No row = defaults (all on). */
export const notificationPrefs = mysqlTable("notification_prefs", {
  userId: id("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  emailMessages: boolean("email_messages").notNull().default(true),
  emailRequests: boolean("email_requests").notNull().default(true),
  updatedAt: updatedAt(),
});

/**
 * What the interviewer has learned about a candidate (from warm-ups, later from their resume), merged across
 * interviews. `owner` is "u:<userId>" or "a:<anonId>" so a try-before-sign-up profile carries over on sign-up.
 */
export const candidateProfiles = mysqlTable("candidate_profiles", {
  owner: varchar("owner", { length: 80 }).primaryKey(),
  userId: id("user_id").references(() => user.id, { onDelete: "cascade" }),
  profile: json("profile").$type<CandidateProfile>().notNull(),
  updatedAt: updatedAt(),
});

export type CandidateProfile = {
  summary: string;
  studies?: string;
  level?: "beginner" | "intermediate" | "advanced";
  interests: string[];
  projects: { name: string; what: string }[];
  goals?: string;
  /** how they came across in the warm-up, so the interviewer can adjust (never shown as a judgment) */
  comfort?: "nervous" | "steady" | "confident";
  tips?: string;
};

/** A student's resume: extracted text, structure, review and interview questions about it. The file isn't kept. */
export const resumes = mysqlTable("resumes", {
  userId: id("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  fileName: varchar("file_name", { length: 200 }),
  text: text("text").notNull(),
  parsed: json("parsed").$type<ResumeParsed>().notNull(),
  review: json("review").$type<ResumeReview>().notNull(),
  /** questions an interviewer would ask about this resume, tagged with the track they fit ("any" = both) */
  questions: json("questions").$type<ResumeQuestion[]>().notNull(),
  updatedAt: updatedAt(),
});

export type ResumeParsed = {
  name?: string;
  education: { school: string; degree: string; dates?: string }[];
  experience: { role: string; org: string; dates?: string; bullets: string[] }[];
  projects: { name: string; tech: string[]; bullets: string[] }[];
  skills: string[];
};
export type ResumeReview = {
  score: number;
  verdict: string;
  strengths: string[];
  fixes: { issue: string; suggestion: string }[];
  rewrites: { before: string; after: string }[];
  /** per track: how well the resume fits it and which keywords are missing */
  fit: { track: string; score: number; missing: string[] }[];
};
export type ResumeQuestion = { id: string; track: string; kind: "project" | "experience"; q: string; covers: string[] };

/** A job posting a student is preparing for: our analysis of it, and a researched prep brief. */
export const jobTargets = mysqlTable(
  "job_targets",
  {
    id: id().primaryKey(),
    userId: id("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    company: varchar("company", { length: 200 }).notNull(),
    url: varchar("url", { length: 500 }),
    posting: text("posting").notNull(),
    analysis: json("analysis").$type<JobAnalysis>().notNull(),
    brief: json("brief").$type<JobBrief>(),
    status: mysqlEnum("status", ["researching", "ready", "failed"]).notNull().default("researching"),
    createdAt: createdAt(),
  },
  (t) => [index("jt_user_idx").on(t.userId)],
);

export type JobAnalysis = {
  summary: string;
  level: string;
  team?: string;
  mustHave: string[];
  niceToHave: string[];
  responsibilities: string[];
  /** our closest track, and how much each of its skills matters for this job (0-3) */
  track: string;
  weights: Record<string, number>;
  /** `skill`: for technical questions, the closest skill id of the chosen track (older analyses don't have it) */
  questions: { id: string; kind: "technical" | "behavioral" | "role"; q: string; covers: string[]; skill?: string; topic?: string; level?: 1 | 2 | 3 }[];
};
export type JobBrief = {
  company: string;
  team: string;
  process: string;
  prepare: string[];
  askThem: string[];
  sources: { title: string; url: string }[];
};

/** Opt-in public result card for one interview. The id is the unguessable link token. */
export const shareCards = mysqlTable(
  "share_cards",
  {
    id: id().primaryKey(),
    sessionId: id("session_id").notNull().references(() => interviewSessions.id, { onDelete: "cascade" }),
    userId: id("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    showName: boolean("show_name").notNull().default(true),
    views: int("views").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("sc_session_idx").on(t.sessionId)],
);

/* ───────────── Planner ───────────── */

export const PLAN_KINDS = ["interview", "drill", "exercise", "mentor", "study"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];

export const planItems = mysqlTable(
  "plan_items",
  {
    id: id().primaryKey(),
    userId: id("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    kind: mysqlEnum("kind", PLAN_KINDS).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    trackId: varchar("track_id", { length: 48 }),
    gapKey: varchar("gap_key", { length: 64 }),
    startsAt: timestamp("starts_at", { fsp: 3 }).notNull(),
    durationMin: int("duration_min").notNull().default(30),
    doneAt: timestamp("done_at", { fsp: 3 }),
    createdAt: createdAt(),
  },
  (t) => [index("plan_user_idx").on(t.userId, t.startsAt)],
);

/* ───────────── Question bank critic ───────────── */

/**
 * The nightly critic's latest read on each bank question, from real answers (lib/critic.ts). Suggestions only:
 * the bank files change when an admin edits them.
 */
export const questionReviews = mysqlTable("question_reviews", {
  questionId: varchar("question_id", { length: 64 }).primaryKey(),
  trackId: varchar("track_id", { length: 64 }).notNull(),
  asked: int("asked").notNull(),
  /** average note score ×10 (1-5 scale) */
  avgScore10: int("avg_score10").notNull(),
  verdict: mysqlEnum("verdict", ["ok", "revise"]).notNull(),
  issues: json("issues").$type<string[]>().notNull(),
  suggestion: json("suggestion").$type<{ q?: string; covers?: string[] }>(),
  stats: json("stats").$type<{ missed: { point: string; rate: number }[] }>(),
  reviewedAt: timestamp("reviewed_at", { fsp: 3 }).notNull().defaultNow(),
});

/* ───────────── Analytics ───────────── */

export const events = mysqlTable(
  "events",
  {
    id: int("id").autoincrement().primaryKey(),
    anonId: id("anon_id"),
    userId: id("user_id"),
    name: varchar("name", { length: 64 }).notNull(),
    props: json("props").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("ev_name_idx").on(t.name, t.createdAt)],
);

/**
 * Page views for the admin analytics. Privacy by design: no raw IP is stored, only a truncated prefix
 * (203.0.113.x / first 3 IPv6 groups); `visitor` is a keyed hash of the anonymous cookie (a stable label,
 * not reversible); browsers sending GPC/DNT get neither. Rows older than 90 days are deleted.
 */
export const visits = mysqlTable(
  "visits",
  {
    id: int("id").autoincrement().primaryKey(),
    visitor: varchar("visitor", { length: 16 }),
    anonId: id("anon_id"),
    userId: id("user_id"),
    path: varchar("path", { length: 300 }).notNull(),
    referrer: varchar("referrer", { length: 200 }),
    utm: varchar("utm", { length: 120 }),
    ipPrefix: varchar("ip_prefix", { length: 48 }),
    country: varchar("country", { length: 2 }),
    device: varchar("device", { length: 16 }),
    browser: varchar("browser", { length: 32 }),
    os: varchar("os", { length: 32 }),
    createdAt: createdAt(),
  },
  (t) => [index("visit_time_idx").on(t.createdAt), index("visit_visitor_idx").on(t.visitor, t.createdAt), index("visit_anon_idx").on(t.anonId)],
);
