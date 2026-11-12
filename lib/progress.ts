import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { Viewer } from "@/lib/identity";

const { interviewSessions: S, diagnoses: D, attempts: A, exercises: E } = schema;

const owner = (viewer: Viewer) => (viewer.user ? eq(S.userId, viewer.user.id) : eq(S.anonId, viewer.anonId));

export async function sessionHistory(viewer: Viewer) {
  return db
    .select({ id: S.id, trackId: S.trackId, mode: S.mode, status: S.status, startedAt: S.startedAt, primaryGap: D.primaryGap, readiness: D.readiness })
    .from(S)
    .leftJoin(D, eq(D.sessionId, S.id))
    .where(owner(viewer))
    .orderBy(desc(S.startedAt))
    .limit(30);
}

export async function latestGap(viewer: Viewer) {
  const [row] = await db
    .select({ trackId: S.trackId, gap: D.primaryGap, sessionId: S.id })
    .from(S)
    .innerJoin(D, eq(D.sessionId, S.id))
    .where(owner(viewer))
    .orderBy(desc(S.startedAt))
    .limit(1);
  return row ?? null;
}

/** Per-gap first vs best hands-on score: the "4 → 7" improvement number. */
export async function gapProgress(viewer: Viewer) {
  if (!viewer.user) return [];
  const rows = await db
    .select({ score: A.score, createdAt: A.createdAt, gap: E.gapKey, trackId: E.trackId, title: E.title, exerciseId: E.id })
    .from(A)
    .innerJoin(E, eq(E.id, A.exerciseId))
    .where(eq(A.userId, viewer.user.id))
    .orderBy(A.createdAt);
  const by = new Map<string, { trackId: string; gap: string; first: number; best: number; latest: number; count: number }>();
  for (const r of rows) {
    const k = `${r.trackId}:${r.gap}`;
    const cur = by.get(k);
    if (!cur) by.set(k, { trackId: r.trackId, gap: r.gap, first: r.score, best: r.score, latest: r.score, count: 1 });
    else Object.assign(cur, { best: Math.max(cur.best, r.score), latest: r.score, count: cur.count + 1 });
  }
  return [...by.values()];
}

export async function recentAttempts(viewer: Viewer, exerciseIds: string[]) {
  if (!viewer.user || !exerciseIds.length) return [];
  return db.select().from(A).where(and(eq(A.userId, viewer.user.id), inArray(A.exerciseId, exerciseIds))).orderBy(desc(A.createdAt));
}
