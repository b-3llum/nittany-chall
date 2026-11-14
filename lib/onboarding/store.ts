import "server-only";
import { and, eq, isNull, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { Viewer } from "@/lib/identity";
import type { Answers } from "./registry";
import { claimProfile } from "@/lib/interview/profile";

export type OnboardingRecord = { anonId: string; answers: Answers; skipped: string[]; status: string };

const { onboardingState, interviewSessions, attempts, events } = schema;

/** Loads the viewer's onboarding state, claiming anonymous progress into the account on first signed-in load. */
export async function loadOnboarding(viewer: Viewer): Promise<OnboardingRecord> {
  if (viewer.user) {
    await claimAnonymous(viewer.anonId, viewer.user.id);
    const [mine] = await db.select().from(onboardingState).where(eq(onboardingState.userId, viewer.user.id)).limit(1);
    if (mine) return toRecord(mine);
  }
  const [row] = await db.select().from(onboardingState).where(eq(onboardingState.anonId, viewer.anonId)).limit(1);
  if (row && (!row.userId || row.userId === viewer.user?.id)) return toRecord(row);

  const fresh = { anonId: viewer.anonId, userId: viewer.user?.id ?? null, answers: {}, completedSteps: [] };
  await db.insert(onboardingState).values(fresh).onDuplicateKeyUpdate({ set: { anonId: viewer.anonId } });
  return { anonId: viewer.anonId, answers: {}, skipped: [], status: "in_progress" };
}

export async function saveOnboarding(viewer: Viewer, rec: OnboardingRecord, status?: "in_progress" | "awaiting_auth" | "complete") {
  await db
    .update(onboardingState)
    .set({ answers: rec.answers, completedSteps: rec.skipped, ...(status ? { status } : {}) })
    // an account's row is only written by that account (a later anonymous visitor on a shared device shares the cookie)
    .where(and(eq(onboardingState.anonId, rec.anonId), viewer.user ? or(isNull(onboardingState.userId), eq(onboardingState.userId, viewer.user.id)) : isNull(onboardingState.userId)));
}

/**
 * Anonymous → account merge. Policy: if the account already has onboarding state, the account wins for answers
 * but anonymous interview sessions/attempts are always moved (never lose work).
 */
export async function claimAnonymous(anonId: string, userId: string) {
  const [anon] = await db
    .select()
    .from(onboardingState)
    .where(and(eq(onboardingState.anonId, anonId), isNull(onboardingState.userId)))
    .limit(1);

  await db.update(interviewSessions).set({ userId }).where(and(eq(interviewSessions.anonId, anonId), isNull(interviewSessions.userId)));
  await db.update(attempts).set({ userId }).where(and(eq(attempts.anonId, anonId), isNull(attempts.userId)));
  await db.update(events).set({ userId }).where(and(eq(events.anonId, anonId), isNull(events.userId)));
  await claimProfile(anonId, userId);

  if (!anon) return;
  const [existing] = await db.select().from(onboardingState).where(eq(onboardingState.userId, userId)).limit(1);
  if (existing) {
    const merged = { ...(anon.answers as Answers), ...(existing.answers as Answers) };
    await db.update(onboardingState).set({ answers: merged }).where(eq(onboardingState.anonId, existing.anonId));
    await db.delete(onboardingState).where(eq(onboardingState.anonId, anonId));
  } else {
    await db.update(onboardingState).set({ userId }).where(eq(onboardingState.anonId, anonId));
  }
}

/** Copies the student's onboarding answers into their profile once they have an account. */
export async function syncStudentPrefs(userId: string, a: Answers) {
  if (a.role !== "student") return;
  const values = {
    trackId: a.trackId ?? null,
    goal: a.goal ?? null,
    timeline: a.timeline ?? null,
    experience: a.experience ?? null,
    pledge: a.pledge ?? null,
    reminders: (a.reminders ?? "unasked") as "on" | "off" | "unasked",
  };
  await db.insert(schema.studentPrefs).values({ userId, ...values }).onDuplicateKeyUpdate({ set: values });
  if (a.year) await db.insert(schema.profiles).values({ userId, year: a.year }).onDuplicateKeyUpdate({ set: { year: a.year } });
}

function toRecord(r: typeof onboardingState.$inferSelect): OnboardingRecord {
  return { anonId: r.anonId, answers: (r.answers ?? {}) as Answers, skipped: (r.completedSteps ?? []) as string[], status: r.status };
}
