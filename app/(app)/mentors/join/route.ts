import { getViewer } from "@/lib/identity";
import { applyAnswer } from "@/lib/onboarding/registry";
import { loadOnboarding, saveOnboarding } from "@/lib/onboarding/store";

/** "Become a mentor" entry point: pre-answers the role question and starts the mentor path. */
export async function GET() {
  const viewer = await getViewer();
  const rec = await loadOnboarding(viewer);
  if (!rec.answers.role) {
    rec.answers = applyAnswer(rec.answers, "role", "mentor");
    await saveOnboarding(viewer, rec);
  }
  // Relative Location: behind the proxy, req.url is the container's internal address (0.0.0.0:3000).
  return new Response(null, { status: 307, headers: { location: "/start", "cache-control": "no-store" } });
}
