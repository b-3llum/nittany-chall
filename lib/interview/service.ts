import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { generateObject, streamChat, type ChatMessage } from "@/lib/ai/gemini";
import { db, schema } from "@/lib/db";
import { exercisesForGap, requireTrack, type Track } from "@/lib/content/tracks";
import type { Viewer } from "@/lib/identity";
import {
  clamp,
  Diagnosis,
  Drill,
  Grade,
} from "./schemas";
import {
  diagnosisPrompt,
  DIAGNOSIS_SYSTEM,
  drillPrompt,
  DRILL_SYSTEM,
  GRADER_SYSTEM,
  gradePrompt,
  interviewerSystem,
  KICKOFF,
  questionCount,
  stripMarker,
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
  requireTrack(trackId);
  const id = newId();
  await db.insert(S).values({ id, userId: viewer.user?.id ?? null, anonId: viewer.anonId, trackId, mode });
  return id;
}

export async function loadSession(viewer: Viewer, id: string) {
  const [s] = await db.select().from(S).where(eq(S.id, id)).limit(1);
  if (!s || !ownsSession(viewer, s)) return null;
  const turns = await db.select().from(T).where(eq(T.sessionId, id)).orderBy(asc(T.idx));
  const [diagnosis] = await db.select().from(D).where(eq(D.sessionId, id)).limit(1);
  return { session: s, turns, diagnosis: diagnosis ?? null, track: requireTrack(s.trackId) };
}

const toHistory = (turns: (typeof T.$inferSelect)[]): ChatMessage[] =>
  turns.map((t) => ({ role: t.speaker === "interviewer" ? "assistant" : "user", content: t.text }));

/**
 * Saves the candidate's answer (if any), streams the interviewer's reply, saves it, and ends the session when the
 * interviewer says so or a safety cap is hit. Returns a text stream for the client.
 */
export async function interviewerTurn(
  viewer: Viewer,
  sessionId: string,
  answer: { text: string; viaVoice: boolean } | null,
  ctx: CandidateContext,
): Promise<ReadableStream<Uint8Array>> {
  const loaded = await loadSession(viewer, sessionId);
  if (!loaded) throw new Error("not_found");
  const { session, track } = loaded;
  if (session.status !== "active") throw new Error("session_ended");
  let turns = loaded.turns;

  if (answer?.text.trim()) {
    await db.insert(T).values({ sessionId, idx: turns.length, speaker: "candidate", text: answer.text.trim().slice(0, 4000), viaVoice: answer.viaVoice });
    turns = [...turns, { id: 0, sessionId, idx: turns.length, speaker: "candidate", text: answer.text.trim(), viaVoice: answer.viaVoice, createdAt: new Date() }];
  } else if (turns.length > 0) {
    throw new Error("empty_answer");
  }

  const mode = session.mode as InterviewMode;
  const history: ChatMessage[] = [{ role: "user", content: KICKOFF }, ...toHistory(turns)];
  const answers = turns.filter((t) => t.speaker === "candidate").length;
  const cap = questionCount(track, mode) * 2 + 1;
  let ended = false;

  const encoder = new TextEncoder();
  const source = stripMarker(streamChat(interviewerSystem(track, mode, ctx), history), () => (ended = true));

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let full = "";
      try {
        for await (const piece of source) {
          full += piece;
          controller.enqueue(encoder.encode(piece));
        }
        const idx = turns.length;
        await db.insert(T).values({ sessionId, idx, speaker: "interviewer", text: full.trim() || "Thanks, that's all I have." });
        if (ended || answers >= cap) {
          await db.update(S).set({ status: "ended", endedAt: new Date() }).where(eq(S.id, sessionId));
          controller.enqueue(encoder.encode("\u0000END"));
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

/** Runs (once) the structured diagnosis for an ended session. */
export async function diagnose(viewer: Viewer, sessionId: string) {
  const loaded = await loadSession(viewer, sessionId);
  if (!loaded) throw new Error("not_found");
  if (loaded.diagnosis) return loaded.diagnosis;
  const { track, turns } = loaded;
  if (loaded.session.status === "active") throw new Error("still_active");

  const d = await generateObject(DIAGNOSIS_SYSTEM, diagnosisPrompt(track, toHistory(turns)), Diagnosis);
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
  };
  await db.insert(D).values(row).onDuplicateKeyUpdate({ set: { sessionId } });
  await db.update(S).set({ status: "diagnosed" }).where(eq(S.id, sessionId));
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

export async function generateDrill(track: Track, gap: string, avoidTitles: string[]) {
  const d = await generateObject(DRILL_SYSTEM, drillPrompt(track, gap, avoidTitles), Drill, 0.9);
  const id = newId();
  await db.insert(E).values({
    id,
    trackId: track.id,
    gapKey: gap,
    title: d.title.slice(0, 200),
    body: { scenario: d.scenario, artifact: d.artifact.slice(0, 20), task: d.task, rubric: d.rubric.slice(0, 6) },
    source: "generated",
  });
  return id;
}

export async function gradeAttempt(viewer: Viewer, exerciseId: string, answer: string, sessionId?: string) {
  const ex = await getExercise(exerciseId);
  if (!ex) throw new Error("not_found");
  const g = await generateObject(GRADER_SYSTEM, gradePrompt({ title: ex.title, ...ex.body }, answer.slice(0, 6000)), Grade);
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
