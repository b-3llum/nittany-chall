"use server";

import { and, desc, eq, gte, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getTrack, requireTrack, TRACKS } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import { PLAN_KINDS, type PlanKind } from "@/lib/db/schema";
import { track } from "@/lib/events";
import { getViewer } from "@/lib/identity";
import { createSession, generateDrill, pickExercise } from "@/lib/interview/service";
import { limit } from "@/lib/rate-limit";

const { planItems: PI, studentPrefs, interviewSessions: S, diagnoses: D } = schema;
const newId = () => crypto.randomUUID().replaceAll("-", "");

async function me() {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in?next=/planner");
  return { viewer, userId: viewer.user.id };
}

const Item = z.object({
  kind: z.enum(PLAN_KINDS),
  title: z.string().trim().min(1).max(160),
  startsAt: z.iso.datetime({ offset: true }),
  durationMin: z.coerce.number().int().min(15).max(240),
  trackId: z.string().optional(),
  gapKey: z.string().optional(),
});

export async function addPlanItem(input: z.input<typeof Item>) {
  const { userId } = await me();
  if (!(await limit("plan-add", userId, 60, 300))) return { error: "That's a lot of blocks at once. Try again in a bit." };
  const p = Item.safeParse(input);
  if (!p.success) return { error: "Check the block details." };
  const id = newId();
  await db.insert(PI).values({ id, userId, ...p.data, startsAt: new Date(p.data.startsAt), trackId: p.data.trackId || null, gapKey: p.data.gapKey || null });
  revalidatePath("/planner");
  return { id };
}

export async function movePlanItem(id: string, startsAt: string, durationMin?: number) {
  const { userId } = await me();
  const d = new Date(startsAt);
  if (Number.isNaN(d.getTime())) return;
  await db
    .update(PI)
    .set({ startsAt: d, ...(durationMin ? { durationMin: Math.max(15, Math.min(240, Math.round(durationMin))) } : {}) })
    .where(and(eq(PI.id, id), eq(PI.userId, userId)));
  revalidatePath("/planner");
}

export async function togglePlanItem(id: string) {
  const { userId } = await me();
  const [row] = await db.select().from(PI).where(and(eq(PI.id, id), eq(PI.userId, userId))).limit(1);
  if (!row) return;
  await db.update(PI).set({ doneAt: row.doneAt ? null : new Date() }).where(eq(PI.id, id));
  revalidatePath("/planner");
  revalidatePath("/home");
}

export async function deletePlanItem(id: string) {
  const { userId } = await me();
  await db.delete(PI).where(and(eq(PI.id, id), eq(PI.userId, userId)));
  revalidatePath("/planner");
}

/** Opens whatever the block is for: an interview, a fresh drill, the hands-on exercise, the skill page or messages. */
export async function startPlanItem(id: string) {
  const { viewer, userId } = await me();
  const [row] = await db.select().from(PI).where(and(eq(PI.id, id), eq(PI.userId, userId))).limit(1);
  if (!row) redirect("/planner");
  const t = getTrack(row.trackId ?? "") ?? TRACKS[0];
  const gap = row.gapKey && row.gapKey in t.gaps ? row.gapKey : Object.keys(t.gaps)[0];
  let to = "/planner";
  if (row.kind === "interview") {
    const sid = await createSession(viewer, t.id, "full");
    await track(viewer, "interview_started", { mode: "full", track: t.id, from: "planner" });
    to = `/interview/${sid}`;
  } else if (row.kind === "drill") {
    // same cap as "New drill" on a report: a fresh drill can be an AI call
    if (!(await limit("drill", userId, 20, 100))) redirect("/planner?slow=1");
    to = `/practice/${await generateDrill(t, gap)}`;
  } else if (row.kind === "exercise") {
    to = `/practice/${await pickExercise(t, gap)}`;
  } else if (row.kind === "study") {
    to = `/skills/${t.id}/${gap}`;
  } else {
    to = "/messages";
  }
  redirect(to);
}

const DAYS: Record<number, number[]> = { 1: [2], 2: [1, 3], 3: [0, 2, 4], 4: [0, 1, 3, 5], 5: [0, 1, 2, 3, 5] };

/**
 * Fills a week from the student's own commitment (sessions per week from onboarding) and their weakest skills.
 * weekStart is the viewer's local Monday 00:00 as an ISO instant; blocks land at 7pm local.
 */
export async function planMyWeek(weekStart: string) {
  const { viewer, userId } = await me();
  const start = new Date(weekStart);
  if (Number.isNaN(start.getTime())) return { error: "Bad week." };
  const end = new Date(start.getTime() + 7 * 86400000);
  const existing = await db.select({ id: PI.id }).from(PI).where(and(eq(PI.userId, userId), gte(PI.startsAt, start), lt(PI.startsAt, end))).limit(1);
  if (existing.length) return { error: "This week already has a plan. Drag blocks to change it." };

  const [prefs] = await db.select().from(studentPrefs).where(eq(studentPrefs.userId, userId)).limit(1);
  const [last] = await db
    .select({ trackId: S.trackId, gapScores: D.gapScores, primaryGap: D.primaryGap })
    .from(S)
    .innerJoin(D, eq(D.sessionId, S.id))
    .where(eq(S.userId, userId))
    .orderBy(desc(S.startedAt))
    .limit(1);

  const t = requireTrack(last?.trackId ?? prefs?.trackId ?? TRACKS[0].id);
  const ranked = last
    ? [last.primaryGap, ...[...last.gapScores].sort((a, b) => a.score - b.score).map((g) => g.gap)].filter((g, i, a) => g in t.gaps && a.indexOf(g) === i)
    : Object.keys(t.gaps);
  const g1 = ranked[0];
  const g2 = ranked[1] ?? g1;
  const n = Math.max(1, Math.min(5, prefs?.pledge ?? 2));
  const name = (g: string) => t.gaps[g].concept_name;

  const sequence: { kind: PlanKind; title: string; gap?: string; dur: number }[] = [
    { kind: "exercise", title: `Hands-on: ${name(g1)}`, gap: g1, dur: 45 },
    { kind: "drill", title: `Drill: ${name(g1)}`, gap: g1, dur: 30 },
    { kind: "study", title: `Study: ${name(g2)}`, gap: g2, dur: 45 },
    { kind: "drill", title: `Drill: ${name(g2)}`, gap: g2, dur: 30 },
    { kind: "interview", title: "Full mock interview", dur: 45 },
  ];
  const picks = sequence.slice(0, n);
  // An interview soon? Always end the week with a full mock interview.
  if ((prefs?.timeline === "two_weeks" || prefs?.timeline === "semester") && !picks.some((p) => p.kind === "interview")) picks[picks.length - 1] = sequence[4];

  const days = DAYS[n];
  const rows = picks.map((p, i) => ({
    id: newId(),
    userId,
    kind: p.kind,
    title: p.title,
    trackId: t.id,
    gapKey: p.gap ?? null,
    startsAt: new Date(start.getTime() + days[i] * 86400000 + 19 * 3600000),
    durationMin: p.dur,
  }));
  await db.insert(PI).values(rows);
  await track(viewer, "plan_generated", { n });
  revalidatePath("/planner");
  revalidatePath("/home");
  return { ok: true };
}
