import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { generateObject, panelSize, streamChat, type ChatMessage } from "@/lib/ai/gemini";
import { noteAnswer, notesOf, notesSettled, stockDrills, takeDrill } from "./agents";
import { combineDiagnoses, combineGrades } from "./panel";
import { db, schema } from "@/lib/db";
import type { QuestionReview, SessionSettings } from "@/lib/db/schema";
import { LENGTHS, pickPlan, questionById, type Question } from "@/lib/content/questions";
import { exercisesForGap, requireTrack, type Track } from "@/lib/content/tracks";
import type { Viewer } from "@/lib/identity";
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
  interviewerSystem,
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

export async function createSession(viewer: Viewer, trackId: string, mode: InterviewMode) {
  const track = requireTrack(trackId);
  const id = newId();
  const settings: SessionSettings = { length: questionCount(track, mode), level: 2 };
  await db.insert(S).values({ id, userId: viewer.user?.id ?? null, anonId: viewer.anonId, trackId, mode, settings });
  return id;
}

/** Changes length/difficulty/focus before the first question is asked. */
export async function configureSession(viewer: Viewer, id: string, input: { length: number; level: number; focus?: string | null }) {
  const loaded = await loadSession(viewer, id);
  if (!loaded) throw new Error("not_found");
  if (loaded.session.status !== "active" || loaded.turns.length) throw new Error("already_started");
  const { track, session } = loaded;
  const length = session.mode === "mini" ? 2 : LENGTHS.some((l) => l.value === input.length) ? input.length : 4;
  const level = ([1, 2, 3] as const).find((l) => l === input.level) ?? 2;
  const focus = input.focus && input.focus in track.gaps ? input.focus : null;
  await db.update(S).set({ settings: { length, level, focus } }).where(eq(S.id, id));
}

/** Question ids this person was already asked on this track (so new interviews don't repeat them). */
async function seenQuestions(viewer: Viewer, trackId: string) {
  const owner = viewer.user ? eq(S.userId, viewer.user.id) : eq(S.anonId, viewer.anonId);
  const rows = await db.select({ settings: S.settings }).from(S).where(and(owner, eq(S.trackId, trackId))).orderBy(desc(S.startedAt)).limit(30);
  return rows.flatMap((r) => r.settings?.plan ?? []);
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

/**
 * Saves the candidate's answer (if any), streams the interviewer's reply, saves it, and ends the session when the
 * interviewer says so or a safety cap is hit. Returns a text stream for the client.
 */
export async function interviewerTurn(
  viewer: Viewer,
  sessionId: string,
  answer: { text: string; viaVoice: boolean; ms?: number } | null,
  ctx: CandidateContext,
): Promise<ReadableStream<Uint8Array>> {
  const loaded = await loadSession(viewer, sessionId);
  if (!loaded) throw new Error("not_found");
  const { session, track } = loaded;
  if (session.status !== "active") throw new Error("session_ended");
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
  const prompt = diagnosisPrompt(track, history, plan, notesOf(turns));
  const d = combineDiagnoses(await panel((i) => generateObject(DIAGNOSIS_SYSTEM, prompt, Diagnosis, 0.2 + i * 0.25, i ? "agent" : "work")));
  const asked = questionByTurn(turns);
  const review: QuestionReview[] = d.review
    .filter((r) => r.q >= 1 && (plan.length ? r.q <= plan.length : true))
    .slice(0, 8)
    .map((r) => {
      const q = plan[r.q - 1];
      const gap = q?.gap ?? turns.find((t, i) => asked[i] === r.q && t.meta?.gap)?.meta?.gap ?? "";
      return { q: r.q, qid: q?.id, gap, question: r.question, you: r.you, verdict: r.verdict, points: r.points.slice(0, 6), tip: r.tip };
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
    readiness: clamp(d.overall_readiness, 1, 10),
    summary: d.summary,
    strengths: d.strengths.slice(0, 3),
    gapScores: scored,
    review,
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
  const g = combineGrades(await panel((i) => generateObject(GRADER_SYSTEM, prompt, Grade, 0.2 + i * 0.25, i ? "agent" : "work")));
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
