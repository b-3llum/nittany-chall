import { NextResponse } from "next/server";
import { getViewer } from "@/lib/identity";
import { applyAnswer } from "@/lib/onboarding/registry";
import { loadOnboarding, saveOnboarding } from "@/lib/onboarding/store";

/** "Become a mentor" entry point: pre-answers the role question and starts the mentor path. */
export async function GET(req: Request) {
  const viewer = await getViewer();
  const rec = await loadOnboarding(viewer);
  if (!rec.answers.role) {
    rec.answers = applyAnswer(rec.answers, "role", "mentor");
    await saveOnboarding(viewer, rec);
  }
  return NextResponse.redirect(new URL("/start", req.url));
}
