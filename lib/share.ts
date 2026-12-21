import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getTrack } from "@/lib/content/tracks";
import { safeName } from "@/lib/safe-name";

const { shareCards: C, interviewSessions: S, diagnoses: D, user: U } = schema;

export const shareUrl = (token: string) => `${process.env.BETTER_AUTH_URL ?? "http://localhost:3000"}/card/${token}`;

export async function shareFor(sessionId: string, userId: string) {
  const [row] = await db.select().from(C).where(and(eq(C.sessionId, sessionId), eq(C.userId, userId))).limit(1);
  return row ?? null;
}

export type CardData = {
  name: string | null;
  role: string;
  trackName: string;
  mode: "mini" | "full";
  date: Date;
  readiness: number;
  /** Change in readiness since the person's first diagnosed interview on this track; null when this is the first. */
  growth: number | null;
  strengths: string[];
  top: { name: string; score: number }[];
  practicing: string | null;
};

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Public card contents. Deliberately excludes answers, transcript, evidence quotes and the summary. */
export async function loadCard(token: string): Promise<CardData | null> {
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(token)) return null;
  const [row] = await db
    .select({ card: C, session: S, d: D, name: U.name })
    .from(C)
    .innerJoin(S, eq(S.id, C.sessionId))
    .innerJoin(D, eq(D.sessionId, C.sessionId))
    .innerJoin(U, eq(U.id, C.userId))
    .where(eq(C.id, token))
    .limit(1);
  if (!row) return null;
  const track = getTrack(row.session.trackId);
  if (!track) return null;

  const [first] = await db
    .select({ readiness: D.readiness, sessionId: D.sessionId })
    .from(D)
    .innerJoin(S, eq(S.id, D.sessionId))
    .where(and(eq(S.userId, row.card.userId), eq(S.trackId, row.session.trackId), eq(S.mode, "full")))
    .orderBy(asc(S.startedAt))
    .limit(1);
  // growth compares scored (full) interviews only; a mini card has no number to grow from
  const growth = row.session.mode === "full" && first && first.sessionId !== row.session.id ? row.d.readiness - first.readiness : null;

  const gapName = (g: string) => track.gaps[g]?.concept_name ?? g;
  return {
    // a public page under our brand: no link-like names or strengths (model output can be steered by the candidate)
    name: row.card.showName ? safeName(row.name, "") || null : null,
    role: track.role,
    trackName: track.name,
    mode: row.session.mode,
    date: row.session.startedAt,
    readiness: row.d.readiness,
    growth,
    strengths: row.d.strengths.filter((s) => !/(:\/\/|www\.|@|\.(com|org|net|io|co|xyz|app|dev|ru|link)\b)/i.test(s)).slice(0, 3).map((s) => clip(s, 70)),
    // Only real strengths: 3+/5 and not the gap they're still working on.
    top: [...row.d.gapScores]
      .filter((g) => g.score >= 3 && g.gap !== row.d.primaryGap)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((g) => ({ name: gapName(g.gap), score: g.score })),
    practicing: track.gaps[row.d.primaryGap] ? gapName(row.d.primaryGap) : null,
  };
}

export async function countView(token: string) {
  await db.update(C).set({ views: sql`${C.views} + 1` }).where(eq(C.id, token)).catch(() => {});
}
