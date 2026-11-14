import "server-only";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import { getTrack, type Track } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import type { Viewer } from "@/lib/identity";
import { postingTopics } from "@/lib/interview/flow";

const { interviewSessions: S, diagnoses: D, attempts: A, exercises: E, planItems: PI } = schema;
const TZ = "America/New_York";

const owner = (viewer: Viewer) => (viewer.user ? eq(S.userId, viewer.user.id) : eq(S.anonId, viewer.anonId));

export type Diagnosed = { id: string; trackId: string; mode: "mini" | "full"; at: Date; readiness: number; primaryGap: string; gapLabel: string; gapScores: { gap: string; score: number; evidence: string }[] };
export type AttemptRow = { id: string; exerciseId: string; title: string; trackId: string; gap: string; source: "curated" | "generated"; score: number; at: Date };

/** Everything the dashboards need, in two queries. */
export async function loadActivity(viewer: Viewer) {
  const [rows, attempts] = await Promise.all([
    db
      .select({ id: S.id, trackId: S.trackId, mode: S.mode, status: S.status, at: S.startedAt, readiness: D.readiness, primaryGap: D.primaryGap, gapScores: D.gapScores, settings: S.settings })
      .from(S)
      .leftJoin(D, eq(D.sessionId, S.id))
      .where(owner(viewer))
      .orderBy(asc(S.startedAt)),
    viewer.user
      ? db
          .select({ id: A.id, exerciseId: A.exerciseId, title: E.title, trackId: E.trackId, gap: E.gapKey, source: E.source, score: A.score, at: A.createdAt })
          .from(A)
          .innerJoin(E, eq(E.id, A.exerciseId))
          .where(eq(A.userId, viewer.user.id))
          .orderBy(asc(A.createdAt))
      : Promise.resolve([] as AttemptRow[]),
  ]);
  // gapLabel: how to name the #1 gap (a job interview uses the posting's own skill name)
  const sessions = rows.map(({ settings, ...s }) => ({ ...s, gapLabel: s.primaryGap ? (postingTopics(settings?.custom)[s.primaryGap] ?? gapName(s.trackId, s.primaryGap)) : "" }));
  const diagnosed: Diagnosed[] = sessions
    .filter((s) => s.readiness != null)
    .map((s) => ({ id: s.id, trackId: s.trackId, mode: s.mode, at: s.at, readiness: s.readiness!, primaryGap: s.primaryGap!, gapLabel: s.gapLabel, gapScores: s.gapScores ?? [] }));
  return { sessions, diagnosed, attempts: attempts as AttemptRow[] };
}

export type Activity = Awaited<ReturnType<typeof loadActivity>>;

export type SkillState = {
  gap: string;
  name: string;
  /** latest interview score 1–5, oldest → newest history */
  interview: number | null;
  history: number[];
  best: number | null;
  attempts: number;
  /** 0–1 blended mastery; null when never tested */
  mastery: number | null;
  evidence: { text: string; at: Date; score: number }[];
};

export function skillStates(track: Track, act: Activity): SkillState[] {
  return Object.entries(track.gaps).map(([gap, g]) => {
    const hist = act.diagnosed.filter((d) => d.trackId === track.id).flatMap((d) => d.gapScores.filter((s) => s.gap === gap).map((s) => ({ ...s, at: d.at })));
    const tries = act.attempts.filter((a) => a.trackId === track.id && a.gap === gap);
    const interview = hist.at(-1)?.score ?? null;
    const best = tries.length ? Math.max(...tries.map((t) => t.score)) : null;
    const parts = [interview != null ? interview / 5 : null, best != null ? best / 10 : null].filter((x): x is number => x != null);
    return {
      gap,
      name: g.concept_name,
      interview,
      history: hist.map((h) => h.score),
      best,
      attempts: tries.length,
      mastery: parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null,
      evidence: hist.filter((h) => h.evidence).map((h) => ({ text: h.evidence, at: h.at, score: h.score })).reverse(),
    };
  });
}

export function masteryTone(m: number | null) {
  if (m == null) return "neutral" as const;
  if (m >= 0.75) return "mint" as const;
  if (m >= 0.55) return "sky" as const;
  if (m >= 0.4) return "lemon" as const;
  return "rose" as const;
}
export function masteryLabel(m: number | null) {
  if (m == null) return "Not tested";
  if (m >= 0.75) return "Strong";
  if (m >= 0.55) return "Solid";
  if (m >= 0.4) return "Shaky";
  return "Gap";
}

/** Calendar day key in Penn State's time zone. */
export const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** Activity per day for the last `weeks` weeks (Monday-aligned), for the streak grid. */
export function activityGrid(act: Activity, doneItems: Date[], weeks = 18) {
  const counts = new Map<string, number>();
  const bump = (d: Date) => counts.set(dayKey(d), (counts.get(dayKey(d)) ?? 0) + 1);
  act.sessions.forEach((s) => bump(s.at));
  act.attempts.forEach((a) => bump(a.at));
  doneItems.forEach(bump);

  const today = new Date(dayKey(new Date()) + "T12:00:00Z");
  const dow = (today.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(today.getTime() - (dow + (weeks - 1) * 7) * 86400000);
  const days: { key: string; n: number; future: boolean }[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const key = d.toISOString().slice(0, 10);
    days.push({ key, n: counts.get(key) ?? 0, future: d > today });
  }
  // weekly streak: consecutive weeks (ending this week or last) with any activity
  const weekActive = Array.from({ length: weeks }, (_, w) => days.slice(w * 7, w * 7 + 7).some((d) => d.n > 0));
  let streak = 0;
  for (let w = weeks - 1; w >= 0; w--) {
    if (weekActive[w]) streak++;
    else if (w === weeks - 1) continue; // this week not started yet is fine
    else break;
  }
  const activeDays = days.filter((d) => d.n > 0).length;
  return { days, streak, activeDays };
}

export async function planWindow(userId: string, from: Date, to: Date) {
  return db
    .select()
    .from(PI)
    .where(and(eq(PI.userId, userId), gte(PI.startsAt, from)))
    .orderBy(asc(PI.startsAt))
    .then((rows) => rows.filter((r) => r.startsAt < to));
}

export async function doneItemDates(userId: string) {
  const rows = await db.select({ doneAt: PI.doneAt }).from(PI).where(eq(PI.userId, userId)).orderBy(desc(PI.doneAt)).limit(200);
  return rows.flatMap((r) => (r.doneAt ? [r.doneAt] : []));
}

export const trackName = (id: string) => getTrack(id)?.name ?? id;
export const gapName = (trackId: string, gap: string | null | undefined) => (gap ? getTrack(trackId)?.gaps[gap]?.concept_name ?? gap : "");
