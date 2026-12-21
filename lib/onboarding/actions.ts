"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ANON_COOKIE, anonCookieOptions, newAnonId } from "@/lib/anon-cookie";
import { TRACKS } from "@/lib/content/tracks";
import { track } from "@/lib/events";
import { getViewer as currentViewer, MISSING_ANON, type Viewer } from "@/lib/identity";
import { createSession } from "@/lib/interview/service";
import { applyAnswer, STEP_BY_ID } from "./registry";
import { anonClaimedByAccount, loadOnboarding, saveOnboarding } from "./store";

/**
 * The viewer, with an anonymous id these actions can write under. A signed-out visitor whose cookie still points at
 * an account's claimed onboarding (someone signed out on this device before sign-out rotated the cookie) gets a fresh
 * id; otherwise every answer would be dropped and /start would ask the first question forever.
 */
async function getViewer(): Promise<Viewer> {
  const viewer = await currentViewer();
  if (viewer.user) return viewer;
  if (viewer.anonId !== MISSING_ANON && !(await anonClaimedByAccount(viewer.anonId))) return viewer;
  const anonId = newAnonId();
  (await cookies()).set(ANON_COOKIE, anonId, anonCookieOptions());
  return { ...viewer, anonId };
}

const parse = (raw: FormDataEntryValue | null): unknown => {
  if (raw === null) return undefined;
  const s = String(raw);
  if (s === "true") return true;
  if (/^\d+$/.test(s)) return Number(s);
  return s;
};

/** Commits one onboarding answer, then returns to /start which computes the next step. */
export async function answerStep(formData: FormData) {
  const stepId = String(formData.get("step"));
  const step = STEP_BY_ID[stepId];
  if (!step?.writes) redirect("/start");

  const value = parse(formData.get("value"));
  const valid =
    stepId === "track"
      ? TRACKS.some((t) => t.id === value && t.enabled)
      : step.options?.length
        ? step.options.some((o) => o.value === value)
        : step.kind === "info"
          ? value === true
          : stepId === "reminders"
            ? value === "on"
            : false;
  if (!valid) redirect("/start");

  const viewer = await getViewer();
  const rec = await loadOnboarding(viewer);
  const changedFromBack = rec.answers[step.writes] !== undefined;
  rec.answers = applyAnswer(rec.answers, stepId, value);
  await saveOnboarding(viewer, rec);
  await track(viewer, "onc_step_answered", { step: stepId, value, changedFromBack });
  redirect("/start");
}

/** Declines an optional step ("Not now" / "Maybe later"). */
export async function skipStep(formData: FormData) {
  const stepId = String(formData.get("step"));
  const viewer = await getViewer();
  const rec = await loadOnboarding(viewer);
  if (stepId === "pledge") rec.answers = applyAnswer(rec.answers, "pledge", 0);
  else if (stepId === "reminders") rec.answers = applyAnswer(rec.answers, "reminders", "off");
  else if (!rec.skipped.includes(stepId)) rec.skipped = [...rec.skipped, stepId];
  await saveOnboarding(viewer, rec);
  await track(viewer, "onc_step_skipped", { step: stepId });
  redirect(stepId === "save" ? "/home" : "/start");
}

export async function startMiniInterview() {
  const viewer = await getViewer();
  const rec = await loadOnboarding(viewer);
  if (!rec.answers.trackId) redirect("/start");
  // the first interview is an internship screen (plain-English basics) unless they told us they want a full-time role
  const fullTime = rec.answers.goal === "full_time" || rec.answers.goal === "switching";
  const id = rec.answers.miniSessionId ?? (await createSession(viewer, rec.answers.trackId, "mini", fullTime ? {} : { style: "internship", level: 1 }));
  rec.answers = applyAnswer(rec.answers, "mini", id);
  await saveOnboarding(viewer, rec);
  await track(viewer, "onc_interview_started", { mode: "mini", track: rec.answers.trackId });
  redirect(`/interview/${id}`);
}

export async function finishMiniReport() {
  const viewer = await getViewer();
  const rec = await loadOnboarding(viewer);
  rec.answers = { ...rec.answers, miniReportSeen: true };
  await saveOnboarding(viewer, rec, viewer.user ? "in_progress" : "awaiting_auth");
  redirect("/start");
}
