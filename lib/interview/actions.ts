"use server";

import { redirect } from "next/navigation";
import { track } from "@/lib/events";
import { getViewer } from "@/lib/identity";
import { diagnose, endEarly, generateDrill, gradeAttempt, loadSession, pickExercise, createSession } from "./service";
import { requireTrack } from "@/lib/content/tracks";

const BUSY = "Our AI coach is busy for a moment. Please try again in a few seconds; your answers are saved.";

export async function finishInterview(sessionId: string): Promise<{ error: string } | undefined> {
  const viewer = await getViewer();
  let d;
  try {
    d = await diagnose(viewer, sessionId);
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
  redirect(`/report/${sessionId}`);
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
  try {
    const attemptId = await gradeAttempt(viewer, exerciseId, answer, sessionId);
    await track(viewer, "attempt_graded", { exerciseId, attemptId });
  } catch (e) {
    console.error(e);
    return { error: "Grading failed. Please try again in a moment." };
  }
  redirect(`/practice/${exerciseId}${sessionId ? `?session=${sessionId}` : ""}`);
}

export async function newDrill(trackId: string, gap: string) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in");
  const track_ = requireTrack(trackId);
  if (!(gap in track_.gaps)) redirect("/home");
  const id = await generateDrill(track_, gap, track_.exercises.map((e) => e.title));
  await track(viewer, "drill_generated", { track: trackId, gap });
  redirect(`/practice/${id}`);
}
