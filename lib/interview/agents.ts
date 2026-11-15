import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { generateObject, type ChatMessage } from "@/lib/ai/gemini";
import { db, schema } from "@/lib/db";
import type { TurnMeta } from "@/lib/db/schema";
import type { Question } from "@/lib/content/questions";
import type { Track } from "@/lib/content/tracks";
import { z } from "zod";
import { AnswerNote, clamp, Drill } from "./schemas";
import { drillPrompt, drillReviewPrompt, DRILL_REVIEW_SYSTEM, DRILL_SYSTEM, NOTE_SYSTEM, notePrompt } from "./prompts";

const { interviewTurns: T, exercises: E } = schema;

/* ───────────── Live note-taker ───────────── */

/** Notes still being written, per session, so the report can wait for them (briefly) instead of missing them. */
const pending = new Map<string, Set<Promise<unknown>>>();

/**
 * Scores one answered question in the background while the interviewer is already replying. Saved on the candidate
 * turn; the report uses it as a second opinion and it never delays the call.
 */
export function noteAnswer(sessionId: string, idx: number, meta: TurnMeta | null, n: number, q: Pick<Question, "q" | "covers">, exchange: ChatMessage[], internship = false) {
  const run = (async () => {
    const note = await generateObject(NOTE_SYSTEM, notePrompt(q, exchange, internship), AnswerNote, 0.1, "agent");
    if (note.attempt === false) return; // "what was the question again?" is not an answer: no score
    const short = (xs: string[]) => xs.map((x) => x.slice(0, 160)).slice(0, 8);
    await db
      .update(T)
      .set({
        meta: {
          ...(meta ?? {}),
          note: {
            q: n,
            verdict: note.verdict,
            hit: short(note.hit),
            missed: short(note.missed),
            score: clamp(note.score, 1, 5),
            evidence: note.evidence.slice(0, 200),
          },
        },
      })
      .where(and(eq(T.sessionId, sessionId), eq(T.idx, idx)));
  })().catch((e) => console.warn("[note] skipped:", String((e as Error)?.message ?? e).slice(0, 120)));
  const set = pending.get(sessionId) ?? new Set();
  set.add(run);
  pending.set(sessionId, set);
  void run.finally(() => {
    set.delete(run);
    if (!set.size) pending.delete(sessionId);
  });
}

/** Waits for this session's notes to land, up to `ms`. */
export async function notesSettled(sessionId: string, ms = 8000) {
  const set = pending.get(sessionId);
  if (!set?.size) return;
  await Promise.race([Promise.allSettled([...set]), new Promise((r) => setTimeout(r, ms))]);
}

/** Latest note per question, from the saved turns. */
export function notesOf(turns: { speaker: string; meta: TurnMeta | null }[]) {
  const byQ = new Map<number, NonNullable<TurnMeta["note"]>>();
  for (const t of turns) if (t.speaker === "candidate" && t.meta?.note) byQ.set(t.meta.note.q, t.meta.note);
  return [...byQ.values()].sort((a, b) => a.q - b.q);
}

/* ───────────── Drill stock ───────────── */

const newId = () => crypto.randomUUID().replaceAll("-", "");
const STOCK = 2;

async function writeDrill(track: Track, gap: string, chain: "work" | "agent", servedAt: Date | null) {
  const avoid = [
    ...track.exercises.map((e) => e.title),
    ...(await db.select({ title: E.title }).from(E).where(and(eq(E.trackId, track.id), eq(E.gapKey, gap))).limit(40)).map((r) => r.title),
  ];
  let d = await generateObject(DRILL_SYSTEM, drillPrompt(track, gap, avoid), Drill, 0.9, chain);
  // stocked drills (nobody waiting) get a second agent's review first; a broken one is fixed or written again
  if (chain === "agent") d = await reviewed(track, gap, d, avoid);
  const id = newId();
  await db.insert(E).values({
    id,
    trackId: track.id,
    gapKey: gap,
    title: d.title.slice(0, 200),
    body: { scenario: d.scenario, artifact: d.artifact.slice(0, 20), task: d.task, rubric: d.rubric.slice(0, 6) },
    source: "generated",
    servedAt,
  });
  return id;
}

const DrillReview = z.object({
  ok: z.boolean().describe("true only if every check passes"),
  problems: z.array(z.string()).describe("each failed check, specific, under 25 words"),
  revised: Drill.optional().describe("when not ok and fixable: the corrected drill (same skill, same shape)"),
});

/**
 * Reviewer agent: checks a drill the way a careful hiring manager would before a student sees it. Fixable problems
 * come back corrected; otherwise the drill is written again (once). The review is best effort: if it fails, the
 * original drill stands.
 */
async function reviewed(track: Track, gap: string, d: Drill, avoid: string[]): Promise<Drill> {
  try {
    for (let round = 0; round < 2; round++) {
      const r = await generateObject(DRILL_REVIEW_SYSTEM, drillReviewPrompt(track, gap, d), DrillReview, 0.1, "agent");
      if (r.ok) return d;
      console.info(`[drills] review (${track.id}:${gap}) flagged: ${r.problems.slice(0, 3).join(" | ").slice(0, 200)}`);
      const fixed = r.revised ? Drill.safeParse(r.revised) : null;
      if (fixed?.success && fixed.data.artifact.length && fixed.data.rubric.length) d = fixed.data;
      else d = await generateObject(DRILL_SYSTEM, drillPrompt(track, gap, avoid), Drill, 0.9, "agent");
    }
  } catch (e) {
    console.warn("[drills] review skipped:", String((e as Error)?.message ?? e).slice(0, 120));
  }
  return d;
}

const refilling = new Set<string>();
/** Keeps a couple of fresh drills ready per skill, written in the background. */
export function stockDrills(track: Track, gap: string) {
  const key = `${track.id}:${gap}`;
  if (refilling.has(key)) return;
  refilling.add(key);
  void (async () => {
    const have = await db
      .select({ id: E.id })
      .from(E)
      .where(and(eq(E.trackId, track.id), eq(E.gapKey, gap), eq(E.source, "generated"), isNull(E.servedAt)));
    for (let i = have.length; i < STOCK; i++) await writeDrill(track, gap, "agent", null);
  })()
    .catch((e) => console.warn("[drills] stock refill failed:", String((e as Error)?.message ?? e).slice(0, 120)))
    .finally(() => refilling.delete(key));
}

/** A brand-new drill for this skill: instantly from stock when there is one, otherwise written now. */
export async function takeDrill(track: Track, gap: string) {
  for (let tries = 0; tries < 3; tries++) {
    const [row] = await db
      .select({ id: E.id })
      .from(E)
      .where(and(eq(E.trackId, track.id), eq(E.gapKey, gap), eq(E.source, "generated"), isNull(E.servedAt)))
      .orderBy(asc(E.createdAt))
      .limit(1);
    if (!row) break;
    const [res] = await db
      .update(E)
      .set({ servedAt: new Date() })
      .where(and(eq(E.id, row.id), isNull(E.servedAt)));
    if (res.affectedRows === 1) {
      stockDrills(track, gap);
      return row.id;
    }
  }
  const id = await writeDrill(track, gap, "work", new Date());
  stockDrills(track, gap);
  return id;
}
