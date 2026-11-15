import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { generateObject, panelSize, streamChat, type ChatMessage } from "@/lib/ai/gemini";
import { luminalConfigured } from "@/lib/ai/openai-compat";
import { noteAnswer, notesOf, notesSettled, stockDrills, takeDrill } from "./agents";
import { combineDiagnoses, combineGrades, readinessFrom } from "./panel";
import { factCheck } from "./factcheck";
import { BEHAVIORAL, defaultOpening, flowState, nextBrief, questionIn, resolveOpening, type FlowPlan, type Opening } from "./flow";
import { loadProfile, ownerKey, profileForPrompt, profileFromWarmup } from "./profile";
import { loadResume, resumeQuestionsFor } from "@/lib/resume";
import { jobTechnical, loadJob } from "@/lib/jobs";
import { db, schema } from "@/lib/db";
import type { QuestionReview, SessionSettings, TurnMeta } from "@/lib/db/schema";
import { LENGTHS, pickPlan, questionById, type Question } from "@/lib/content/questions";
import { exercisesForGap, requireTrack, type Track } from "@/lib/content/tracks";
import type { Viewer } from "@/lib/identity";
import { limitViewer } from "@/lib/rate-limit";
import {
  clamp,
  Diagnosis,
  Grade,
} from "./schemas";
import {
  diagnosisPrompt,
  DIAGNOSIS_SYSTEM,
  GRADER_SYSTEM,
  gradePrompt,
  INTERN_BAR,
  interviewerSystem,
  interviewerSystemV3,
  KICKOFF,
  parseInterviewer,
  qTag,
  questionCount,
  type CandidateContext,
  type InterviewMode,
} from "./prompts";

const { interviewSessions: S, interviewTurns: T, diagnoses: D, exercises: E, attempts: A } = schema;

const newId = () => crypto.randomUUID().replaceAll("-", "");

export type SessionRow = typeof S.$inferSelect;

export function ownsSession(viewer: Viewer, s: Pick<SessionRow, "userId" | "anonId">) {
  return (viewer.user && s.userId === viewer.user.id) || (!s.userId && s.anonId === viewer.anonId);
}

export async function createSession(viewer: Viewer, trackId: string, mode: InterviewMode, extra: Partial<SessionSettings> = {}) {
  const track = requireTrack(trackId);
  // every interview (and its 3-grader report) costs AI calls: cap how many one person / IP can start
  if (!(await limitViewer("session", viewer, { user: 20, ip: 100, anonIp: 30 }))) throw new Error("rate_limited");
  const id = newId();
  const settings: SessionSettings = { length: questionCount(track, mode), level: 2, ...extra };
  await db.insert(S).values({ id, userId: viewer.user?.id ?? null, anonId: viewer.anonId, trackId, mode, settings });
  return id;
}

/** Changes length/difficulty/focus before the first question is asked. */
export async function configureSession(viewer: Viewer, id: string, input: { length: number; level: number; focus?: string | null; style?: string }) {
  const loaded = await loadSession(viewer, id);
  if (!loaded) throw new Error("not_found");
  if (loaded.session.status !== "active" || loaded.turns.length) throw new Error("already_started");
  const { track, session } = loaded;
  const length = session.mode === "mini" ? 2 : LENGTHS.some((l) => l.value === input.length) ? input.length : 4;
  const level = ([1, 2, 3] as const).find((l) => l === input.level) ?? 2;
  const focus = input.focus && input.focus in track.gaps ? input.focus : null;
  const style = input.style === "internship" ? "internship" : input.style === "standard" ? "standard" : session.settings?.style;
  await db.update(S).set({ settings: { ...session.settings, length, level: style === "internship" ? 1 : level, focus, style } }).where(eq(S.id, id)); // keeps jobId
}

/** Question ids this person was already asked on this track (so new interviews don't repeat them). */
async function seenQuestions(viewer: Viewer, trackId: string) {
  const owner = viewer.user ? eq(S.userId, viewer.user.id) : eq(S.anonId, viewer.anonId);
  const rows = await db.select({ settings: S.settings }).from(S).where(and(owner, eq(S.trackId, trackId))).orderBy(desc(S.startedAt)).limit(30);
  return rows.flatMap((r) => [...(r.settings?.plan ?? []), ...(r.settings?.background ?? []).map((b) => b.id)]);
}

/** The planned questions for a session (empty for sessions from before the question bank). */
export function planOf(session: Pick<SessionRow, "trackId" | "settings">): Question[] {
  return (session.settings?.plan ?? []).map((id) => questionById(session.trackId, id)).filter((q): q is Question => !!q);
}

/** Which question each interviewer turn opened, carried forward through follow-ups. */
export function questionByTurn(turns: Pick<TurnRow, "speaker" | "meta">[]) {
  let current = 0;
  return turns.map((t) => (t.speaker === "interviewer" && t.meta?.q ? (current = t.meta.q) : current));
}

export type InterviewEvent =
  | { t: "text"; v: string }
  | { t: "q"; n: number; gap: string; gapName: string; artifact?: string[] }
  | { t: "stage"; stage: "warmup" | "background" | "close" }
  | { t: "end" };

export async function loadSession(viewer: Viewer, id: string) {
  const [[s], turns, [diagnosis]] = await Promise.all([
    db.select().from(S).where(eq(S.id, id)).limit(1),
    db.select().from(T).where(eq(T.sessionId, id)).orderBy(asc(T.idx)),
    db.select().from(D).where(eq(D.sessionId, id)).limit(1),
  ]);
  if (!s || !ownsSession(viewer, s)) return null;
  return { session: s, turns, diagnosis: diagnosis ?? null, track: requireTrack(s.trackId) };
}

type TurnRow = typeof T.$inferSelect;

/** Chat history; with `tags`, interviewer turns that opened a question keep their [[Qn]] tag (so the model keeps count). */
const toHistory = (turns: TurnRow[], tags = false): ChatMessage[] =>
  turns.map((t) => ({
    role: t.speaker === "interviewer" ? "assistant" : "user",
    content: tags && t.speaker === "interviewer" && t.meta?.q ? `${qTag(t.meta.q)} ${t.text}` : t.text,
  }));

type Loaded = NonNullable<Awaited<ReturnType<typeof loadSession>>>;
type Answer = { text: string; viaVoice: boolean; ms?: number } | null;

/**
 * Saves the candidate's answer (if any), streams the interviewer's reply, saves it, and ends the session when the
 * interviewer says so or a safety cap is hit. New interviews use flow v3; interviews started before it keep v2.
 */
export async function interviewerTurn(viewer: Viewer, sessionId: string, answer: Answer, ctx: CandidateContext): Promise<ReadableStream<Uint8Array>> {
  const loaded = await loadSession(viewer, sessionId);
  if (!loaded) throw new Error("not_found");
  if (loaded.session.status !== "active") throw new Error("session_ended");
  const v3 = loaded.session.settings?.flow === 3 || (loaded.turns.length === 0 && !loaded.session.settings?.plan?.length);
  return v3 ? turnV3(viewer, sessionId, answer, ctx, loaded) : legacyTurn(viewer, sessionId, answer, ctx, loaded);
}
/** Flow v2 (fixed question plan), kept for interviews that started before v3. */
async function legacyTurn(
  viewer: Viewer,
  sessionId: string,
  answer: { text: string; viaVoice: boolean; ms?: number } | null,
  ctx: CandidateContext,
  loaded: Loaded,
): Promise<ReadableStream<Uint8Array>> {
  const { session, track } = loaded;
  let turns = loaded.turns;
  const mode = session.mode as InterviewMode;

  // Fix the question plan when the interview starts.
  let settings: SessionSettings = session.settings ?? { length: questionCount(track, mode), level: 2 };
  if (!settings.plan?.length && turns.length === 0) {
    const plan = pickPlan(track.id, { n: settings.length, level: settings.level, focus: settings.focus, seen: await seenQuestions(viewer, track.id) });
    settings = { ...settings, plan: plan.map((q) => q.id) };
    await db.update(S).set({ settings }).where(eq(S.id, sessionId));
  }
  const plan = planOf({ trackId: track.id, settings });

  if (answer?.text.trim()) {
    const ms = answer.viaVoice && answer.ms && answer.ms > 0 ? Math.min(Math.round(answer.ms), 15 * 60_000) : undefined;
    const row = { sessionId, idx: turns.length, speaker: "candidate" as const, text: answer.text.trim().slice(0, 4000), viaVoice: answer.viaVoice, meta: ms ? { ms } : null };
    await db.insert(T).values(row);
    turns = [...turns, { id: 0, createdAt: new Date(), ...row }];
    // second assessor scores this question in the background while the interviewer replies
    const qs = questionByTurn(turns);
    const n = qs.at(-1)!;
    if (n && plan[n - 1]) {
      const opened = qs.indexOf(n);
      noteAnswer(sessionId, row.idx, row.meta, n, plan[n - 1], toHistory(turns.slice(opened)));
    }
  } else if (turns.length > 0 && turns.at(-1)!.speaker !== "candidate") {
    // no answer is only valid at the start, or to retry a reply that failed after the answer was saved
    throw new Error("empty_answer");
  }

  const history: ChatMessage[] = [{ role: "user", content: KICKOFF }, ...toHistory(turns, true)];
  const answers = turns.filter((t) => t.speaker === "candidate").length;
  const cap = questionCount(track, mode, settings) * 2 + 1;
  let ended = false;

  const encoder = new TextEncoder();
  const send = (c: ReadableStreamDefaultController<Uint8Array>, e: InterviewEvent) => c.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
  const source = parseInterviewer(streamChat(interviewerSystem(track, mode, ctx, plan, settings.level), history), () => (ended = true));

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = "";
      let opened: number | undefined;
      try {
        for await (const piece of source) {
          if ("tag" in piece) continue; // v3 tags never appear in v2 prompts
          if ("question" in piece) {
            const q = plan[piece.question - 1];
            opened = piece.question;
            const gap = q?.gap ?? "";
            send(controller, { t: "q", n: piece.question, gap, gapName: track.gaps[gap]?.concept_name ?? "", artifact: q?.artifact });
            continue;
          }
          full += piece.text;
          send(controller, { t: "text", v: piece.text });
        }
        const idx = turns.length;
        const q = opened ? plan[opened - 1] : undefined;
        await db.insert(T).values({
          sessionId,
          idx,
          speaker: "interviewer",
          text: full.trim() || "Thanks, that's all I have.",
          meta: opened ? { q: opened, qid: q?.id, gap: q?.gap } : null,
        });
        if (ended || answers >= cap) {
          await db.update(S).set({ status: "ended", endedAt: new Date() }).where(eq(S.id, sessionId));
          send(controller, { t: "end" });
          // start the report now: it's usually ready by the time they click "See my results"
          diagnose(viewer, sessionId).catch((e) => console.error("[diagnose] background run failed", e));
        }
        controller.close();
      } catch (e) {
        controller.error(e);
      }
    },
  });
}

/** Flow v3: warm-up → background → adaptive technical → close, directed turn by turn (see ./flow.ts). */
async function turnV3(viewer: Viewer, sessionId: string, answer: Answer, ctx: CandidateContext, loaded: Loaded): Promise<ReadableStream<Uint8Array>> {
  const { session, track } = loaded;
  let turns = loaded.turns;
  const mini = session.mode === "mini";

  // Fix the skills order and background questions when the interview starts.
  let settings: SessionSettings = session.settings ?? { length: questionCount(track, session.mode as InterviewMode), level: 2 };
  if (settings.flow !== 3) {
    const seen = await seenQuestions(viewer, track.id);
    const job = settings.jobId && viewer.user ? await loadJob(viewer.user.id, settings.jobId) : null;
    // a job interview asks the posting's own technical questions, then the skills that matter most for it;
    // otherwise a varied pick from the bank (focus first)
    const fromPosting = job ? jobTechnical(job.analysis, settings.length) : null;
    const gaps = fromPosting ? fromPosting.gaps : pickPlan(track.id, { n: settings.length, level: settings.level, focus: settings.focus, seen, internship: settings.style === "internship" }).map((q) => q.gap);
    // background: questions about their own resume when they've added one, otherwise one behavioral question
    const resume = !mini && viewer.user ? await loadResume(viewer.user.id) : null;
    const fromResume = resume ? resumeQuestionsFor(resume.questions, track.id, new Set(seen)).map(({ id, q, covers }) => ({ id, q, covers })) : [];
    const fresh = BEHAVIORAL.filter((b) => !seen.includes(b.id));
    const pool = fresh.length ? fresh : BEHAVIORAL;
    const fromJob = job ? job.analysis.questions.filter((q) => q.kind !== "technical").slice(0, 1).map(({ id, q, covers }) => ({ id, q, covers })) : [];
    const background = mini
      ? []
      : job
        ? [...fromJob, ...fromResume].slice(0, 2)
        : fromResume.length
          ? fromResume
          : [pool[Math.floor(Math.random() * pool.length)]];
    settings = { ...settings, flow: 3, gaps, background, seen: seen.slice(0, 60), plan: [], ...(job ? { job: { title: job.title, company: job.company } } : {}), ...(fromPosting?.custom.length ? { custom: fromPosting.custom } : {}) };
    await db.update(S).set({ settings }).where(eq(S.id, sessionId));
  }
  const internship = settings.style === "internship";
  const plan: FlowPlan = { mini, gaps: settings.gaps ?? [], background: settings.background ?? [], level: settings.level, seen: settings.seen ?? [], custom: settings.custom, internship };

  // the state before this answer tells us which item the answer belongs to
  const before = flowState(turns);
  if (answer?.text.trim()) {
    const ms = answer.viaVoice && answer.ms && answer.ms > 0 ? Math.min(Math.round(answer.ms), 15 * 60_000) : undefined;
    const row = { sessionId, idx: turns.length, speaker: "candidate" as const, text: answer.text.trim().slice(0, 4000), viaVoice: answer.viaVoice, meta: ms ? { ms } : null };
    await db.insert(T).values(row);
    turns = [...turns, { id: 0, createdAt: new Date(), ...row }];
    // background helpers: the note-taker scores questions, the profiler learns from the warm-up
    const cur = before.current;
    const opened = turns.findLastIndex((t) => t.speaker === "interviewer" && t.meta?.opens);
    const exchange = toHistory(turns.slice(Math.max(0, opened)));
    if (cur?.stage === "technical") {
      const q = questionIn(track.id, cur.qid, plan.custom);
      if (q) noteAnswer(sessionId, row.idx, row.meta, before.technical.length, q, exchange, internship);
    } else if (cur?.stage === "background") {
      const i = plan.background.findIndex((b) => b.id === cur.qid);
      if (i >= 0) noteAnswer(sessionId, row.idx, row.meta, -(i + 1), plan.background[i], exchange);
    } else if (cur?.stage === "warmup") {
      void profileFromWarmup(viewer, track.role, exchange);
    }
  } else if (turns.length > 0 && turns.at(-1)!.speaker !== "candidate") {
    throw new Error("empty_answer"); // no answer is only valid at the start, or to retry a failed reply
  }

  const lastScore = [...turns].reverse().find((t) => t.speaker === "candidate" && t.meta?.note && t.meta.note.q > 0)?.meta?.note?.score;
  const state = flowState(turns);
  const brief = nextBrief(state, plan, track.id, lastScore);
  const profile = profileForPrompt(await loadProfile(ownerKey(viewer)));
  const system = interviewerSystemV3(track, brief, { mini, ctx, profile, firstName: viewer.user?.name.split(" ")[0] ?? null, total: plan.gaps.length, lastScore, background: plan.background.length, resume: plan.background.some((b) => b.id.startsWith("res-")), job: settings.job, internship });
  const history: ChatMessage[] = [{ role: "user", content: KICKOFF }, ...toHistory(turns)];
  const answers = turns.filter((t) => t.speaker === "candidate").length;
  const cap = 2 + plan.background.length * 2 + plan.gaps.length * 3 + 2; // safety net only
  let ended = false;

  const encoder = new TextEncoder();
  const send = (c: ReadableStreamDefaultController<Uint8Array>, e: InterviewEvent) => c.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
  const source = parseInterviewer(streamChat(system, history), () => (ended = true));

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = "";
      let opened: TurnMeta | null = null;
      let hint = false;
      let stayed = false;
      const openTechnical = (q: Question) => {
        const n = state.technical.length + 1;
        opened = { stage: "technical", opens: true, qid: q.id, gap: q.gap, level: q.level, q: n };
        send(controller, { t: "q", n, gap: q.gap, gapName: (q as { topic?: string }).topic ?? track.gaps[q.gap]?.concept_name ?? "", artifact: q.artifact });
      };
      const open = (o: Opening) => {
        if (o.stage === "technical") return openTechnical(o.q);
        opened = { stage: o.stage, opens: true, ...(o.stage === "background" ? { qid: o.q.id } : {}) };
        send(controller, { t: "stage", stage: o.stage });
      };
      try {
        for await (const piece of source) {
          if ("question" in piece) continue; // v2 tag: not used in v3 prompts
          if ("tag" in piece) {
            const kind = piece.tag.kind;
            if (kind === "HINT") hint = true;
            if (kind === "HINT" || kind === "STAY") stayed = true;
            else if (!opened && !ended) {
              const o = resolveOpening(brief, piece.tag, track.id, plan.custom);
              if (o === "end") ended = true;
              else if (o) open(o);
            }
            continue;
          }
          full += piece.text;
          send(controller, { t: "text", v: piece.text });
        }
        // the interviewer had to move on but forgot the tag: count it as having moved on to the planned item
        // no usable marker: move on if it had to, or if it clearly asked the next question anyway
        if (!opened && !ended && !(stayed && !brief.intro && brief.followupsLeft > 0)) {
          const d = defaultOpening(brief, full);
          if (d === "end") ended = true;
          else if (d) open(d);
        }
        const meta: TurnMeta | null = opened || hint ? { ...(opened ?? {}), ...(hint ? { hint: true } : {}) } : null;
        await db.insert(T).values({ sessionId, idx: turns.length, speaker: "interviewer", text: full.trim() || "Thanks, that's all I have.", meta });
        const o = opened as TurnMeta | null;
        if (o?.stage === "technical" && o.qid) {
          settings = { ...settings, plan: [...(settings.plan ?? []), o.qid] }; // asked so far (also feeds "seen" next time)
          await db.update(S).set({ settings }).where(eq(S.id, sessionId));
        }
        if (ended || answers >= cap) {
          await db.update(S).set({ status: "ended", endedAt: new Date() }).where(eq(S.id, sessionId));
          send(controller, { t: "end" });
          diagnose(viewer, sessionId).catch((e) => console.error("[diagnose] background run failed", e));
        }
        controller.close();
      } catch (e) {
        controller.error(e);
      }
    },
  });
}

export async function endEarly(viewer: Viewer, sessionId: string) {
  const loaded = await loadSession(viewer, sessionId);
  if (!loaded) throw new Error("not_found");
  if (!loaded.turns.some((t) => t.speaker === "candidate")) throw new Error("no_answers");
  await db.update(S).set({ status: "ended", endedAt: new Date() }).where(eq(S.id, sessionId));
}

/**
 * Diagnoses in progress, so the report page waits on the run that started when the interview ended instead of
 * paying for (and waiting on) a second one.
 */
const diagnosing = new Map<string, Promise<typeof D.$inferSelect | undefined>>();

/** Runs (once) the structured diagnosis for an ended session. */
export function diagnose(viewer: Viewer, sessionId: string) {
  let p = diagnosing.get(sessionId);
  if (!p) {
    p = runDiagnosis(viewer, sessionId).finally(() => diagnosing.delete(sessionId));
    diagnosing.set(sessionId, p);
  }
  return p;
}

async function runDiagnosis(viewer: Viewer, sessionId: string) {
  await notesSettled(sessionId);
  const loaded = await loadSession(viewer, sessionId);
  if (!loaded) throw new Error("not_found");
  if (loaded.diagnosis) return loaded.diagnosis;
  const { track, turns, session } = loaded;
  if (session.status === "active") throw new Error("still_active");

  const plan = planOf(session);
  const history = turns.map((t, i): ChatMessage => {
    const h = toHistory([t])[0];
    return t.speaker === "interviewer" && t.meta?.q ? { ...h, content: `[Q${t.meta.q}] ${turns[i].text}` } : h;
  });
  const job = session.settings?.job;
  const prompt =
    diagnosisPrompt(track, history, plan, notesOf(turns)) +
    (job ? `\n\nThey practiced for a real posting: "${job.title}" at ${job.company}. In the summary, say how ready they are for that role specifically.` : "") +
    (session.settings?.style === "internship" ? `\n\n${INTERN_BAR}` : "");
  // graders score independently (median), then a separate agent checks the report's claims against the transcript
  const checked = await factCheck(track, history, combineDiagnoses(await panel((i) => generateObject(DIAGNOSIS_SYSTEM, prompt, Diagnosis, 0.2 + i * 0.25, extraGrader(i)))));
  const d = checked.d;
  const asked = questionByTurn(turns);
  const review: QuestionReview[] = d.review
    .filter((r) => r.q >= 1 && (plan.length ? r.q <= plan.length : true))
    .slice(0, 8)
    .map((r) => {
      const q = plan[r.q - 1];
      const opened = turns.find((t, i) => asked[i] === r.q && t.meta?.gap)?.meta;
      const gap = q?.gap ?? opened?.gap ?? "";
      return { q: r.q, qid: q?.id ?? opened?.qid, gap, question: r.question, you: r.you, verdict: r.verdict, points: r.points.slice(0, 6), tip: r.tip };
    });
  const scored = d.gap_scores.filter((g) => g.gap in track.gaps).map((g) => ({ ...g, score: clamp(g.score, 1, 5) }));
  const primary =
    d.primary_gap in track.gaps
      ? d.primary_gap
      : scored.length
        ? scored.reduce((a, b) => (b.score < a.score ? b : a)).gap
        : Object.keys(track.gaps)[0];

  const row = {
    sessionId,
    primaryGap: primary,
    readiness: readinessFrom(scored.map((g) => g.score), d.overall_readiness),
    summary: d.summary,
    strengths: d.strengths.slice(0, 3),
    gapScores: scored,
    review,
    extras: {
      pitch: { good: d.pitch.good.slice(0, 3), improve: d.pitch.improve.slice(0, 3) },
      story: { good: d.story.good.slice(0, 3), improve: d.story.improve.slice(0, 3) },
      study: d.study.slice(0, 6).map((s) => ({ topic: s.topic.slice(0, 120), why: s.why.slice(0, 240) })),
      why: d.readiness_why.slice(0, 500),
      checked: checked.changed,
    },
  };
  await db.insert(D).values(row).onDuplicateKeyUpdate({ set: { sessionId } });
  await db.update(S).set({ status: "diagnosed" }).where(eq(S.id, sessionId));
  stockDrills(track, primary); // "New drill" on the report opens instantly
  const [saved] = await db.select().from(D).where(eq(D.sessionId, sessionId)).limit(1);
  return saved;
}

/* ───────────── Exercises ───────────── */

/** Ensures curated exercises exist in the DB (idempotent), so attempts can reference them. */
export async function syncCuratedExercises(track: Track) {
  const ids = track.exercises.map((e) => e.id);
  if (!ids.length) return;
  const existing = await db.select({ id: E.id }).from(E).where(inArray(E.id, ids));
  const have = new Set(existing.map((r) => r.id));
  const missing = track.exercises.filter((e) => !have.has(e.id));
  if (missing.length)
    await db.insert(E).values(
      missing.map((e) => ({
        id: e.id,
        trackId: track.id,
        gapKey: e.gap,
        title: e.title,
        body: { scenario: e.scenario, artifact: e.artifact, task: e.task, rubric: e.rubric },
        source: "curated" as const,
      })),
    );
}

export async function pickExercise(track: Track, gap: string) {
  await syncCuratedExercises(track);
  const pool = exercisesForGap(track, gap);
  const chosen = pool[Math.floor(Math.random() * pool.length)] ?? track.exercises[0];
  return chosen.id;
}

export async function getExercise(id: string) {
  const [e] = await db.select().from(E).where(eq(E.id, id)).limit(1);
  return e ?? null;
}

/** A fresh drill on this skill (from the pre-written stock when available). */
export function generateDrill(track: Track, gap: string) {
  return takeDrill(track, gap);
}

/**
 * Runs `panelSize()` independent graders at once and returns the ones that succeeded. One grader is enough to
 * continue; only when all fail does the caller see an error.
 */
/** Extra graders run on Luminal when it's set up (cheap), otherwise on the same strong model as the first one. */
const extraGrader = (i: number) => (i && luminalConfigured() ? "agent" : "work");

async function panel<T>(member: (i: number) => Promise<T>): Promise<T[]> {
  const results = await Promise.allSettled(Array.from({ length: panelSize() }, (_, i) => member(i)));
  const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (!ok.length) throw (results[0] as PromiseRejectedResult).reason;
  return ok;
}

export async function gradeAttempt(viewer: Viewer, exerciseId: string, answer: string, sessionId?: string) {
  const ex = await getExercise(exerciseId);
  if (!ex) throw new Error("not_found");
  const prompt = gradePrompt({ title: ex.title, ...ex.body }, answer.slice(0, 6000));
  const g = combineGrades(await panel((i) => generateObject(GRADER_SYSTEM, prompt, Grade, 0.2 + i * 0.25, extraGrader(i))));
  const id = newId();
  const score = clamp(g.score, 0, 10);
  await db.insert(A).values({
    id,
    userId: viewer.user?.id ?? null,
    anonId: viewer.anonId,
    exerciseId,
    sessionId: sessionId ?? null,
    answer: answer.slice(0, 6000),
    score,
    grade: { verdict: g.verdict, gotRight: g.got_right, missed: g.missed, feedback: g.feedback },
  });
  return id;
}

export async function attemptsFor(viewer: Viewer, filter: { exerciseIds?: string[]; sessionId?: string }) {
  const owner = viewer.user ? eq(A.userId, viewer.user.id) : eq(A.anonId, viewer.anonId);
  const conds = [owner];
  if (filter.exerciseIds?.length) conds.push(inArray(A.exerciseId, filter.exerciseIds));
  if (filter.sessionId) conds.push(eq(A.sessionId, filter.sessionId));
  return db.select().from(A).where(and(...conds)).orderBy(desc(A.createdAt));
}
