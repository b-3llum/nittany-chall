"use server";

import { redirect } from "next/navigation";
import { track } from "@/lib/events";
import { getViewer } from "@/lib/identity";
import { configureSession, diagnose, endEarly, generateDrill, getExercise, gradeAttempt, loadSession, pickExercise, createSession } from "./service";
import { requireTrack } from "@/lib/content/tracks";
import { completePlanned } from "@/lib/planner";
import { limit } from "@/lib/rate-limit";

const BUSY = "Our AI coach is busy for a moment. Please try again in a few seconds; your answers are saved.";

export async function finishInterview(sessionId: string): Promise<{ error: string } | undefined> {
  const viewer = await getViewer();
  let d;
  try {
    d = await diagnose(viewer, sessionId);
    if (!d) throw new Error("diagnosis not saved");
  } catch (e) {
    console.error("[diagnose]", e);
    return { error: BUSY };
  }
  const loaded = await loadSession(viewer, sessionId);
  await track(viewer, "interview_diagnosed", {
    session: sessionId,
    mode: loaded?.session.mode,
    track: loaded?.session.trackId,
    gap: d.primaryGap,
    readiness: d.readiness,
  });
  if (viewer.user && loaded?.session.mode === "full") await completePlanned(viewer.user.id, ["interview"]).catch(() => {});
  redirect(`/report/${sessionId}`);
}

export async function configureInterview(sessionId: string, input: { length: number; level: number; focus?: string | null }) {
  const viewer = await getViewer();
  try {
    await configureSession(viewer, sessionId, input);
  } catch {
    /* already started: keep the existing plan */
  }
}

export async function endInterviewEarly(sessionId: string): Promise<{ error: string } | undefined> {
  const viewer = await getViewer();
  try {
    await endEarly(viewer, sessionId);
  } catch {
    return { error: "Answer at least one question first." };
  }
  await track(viewer, "interview_ended_early", { session: sessionId });
  return finishInterview(sessionId);
}

export async function startFullInterview(trackId: string) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in?next=/home");
  const id = await createSession(viewer, trackId, "full");
  await track(viewer, "interview_started", { mode: "full", track: trackId });
  redirect(`/interview/${id}`);
}

/** Opens the hands-on exercise for the session's primary gap. */
export async function openSessionExercise(sessionId: string) {
  const viewer = await getViewer();
  if (!viewer.user) redirect(`/report/${sessionId}`);
  const loaded = await loadSession(viewer, sessionId);
  if (!loaded?.diagnosis) redirect(`/report/${sessionId}`);
  const exId = await pickExercise(loaded.track, loaded.diagnosis.primaryGap);
  redirect(`/practice/${exId}?session=${sessionId}`);
}

export type GradeState = { error?: string } | undefined;

export async function submitAttempt(_: GradeState, fd: FormData): Promise<GradeState> {
  const viewer = await getViewer();
  if (!viewer.user) return { error: "Please sign in to submit." };
  const exerciseId = String(fd.get("exerciseId"));
  const sessionId = fd.get("sessionId") ? String(fd.get("sessionId")) : undefined;
  const answer = String(fd.get("answer") ?? "").trim();
  if (answer.length < 20) return { error: "Write a bit more. Explain your reasoning like you would to your team lead." };
  if (!(await limit("grade", viewer.user.id, 40, 200))) return { error: "You're going fast. Take a short break and try again." };
  try {
    const attemptId = await gradeAttempt(viewer, exerciseId, answer, sessionId);
    await track(viewer, "attempt_graded", { exerciseId, attemptId });
    const ex = await getExercise(exerciseId);
    if (ex) await completePlanned(viewer.user.id, ex.source === "curated" ? ["exercise", "drill"] : ["drill", "exercise"], ex.gapKey).catch(() => {});
  } catch (e) {
    console.error(e);
    return { error: "Grading failed. Please try again in a moment." };
  }
  redirect(`/practice/${exerciseId}${sessionId ? `?session=${sessionId}` : ""}`);
}

/** Opens a curated hands-on exercise for any skill (from the Skills and Practice pages). */
export async function practiceSkill(trackId: string, gap: string) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in");
  const t = requireTrack(trackId);
  if (!(gap in t.gaps)) redirect("/skills");
  redirect(`/practice/${await pickExercise(t, gap)}`);
}

export async function newDrill(trackId: string, gap: string) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in");
  const track_ = requireTrack(trackId);
  if (!(gap in track_.gaps)) redirect("/home");
  if (!(await limit("drill", viewer.user.id, 20, 100))) redirect(`/skills/${trackId}/${gap}?slow=1`);
  const id = await generateDrill(track_, gap, track_.exercises.map((e) => e.title));
  await track(viewer, "drill_generated", { track: trackId, gap });
  redirect(`/practice/${id}`);
}
