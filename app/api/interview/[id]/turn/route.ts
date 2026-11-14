import { getViewer } from "@/lib/identity";
import { interviewerTurn } from "@/lib/interview/service";
import { loadOnboarding } from "@/lib/onboarding/store";
import { limitViewer } from "@/lib/rate-limit";

export async function POST(req: Request, ctx: RouteContext<"/api/interview/[id]/turn">) {
  const { id } = await ctx.params;
  const viewer = await getViewer();
  // independent lookups in parallel: every millisecond here is dead air on the call
  const [allowed, body, onboarding] = await Promise.all([
    limitViewer("turn", viewer, { user: 80, ip: 400, anonIp: 150 }),
    req.json().catch(() => ({})) as Promise<{ text?: string; viaVoice?: boolean; ms?: number }>,
    loadOnboarding(viewer),
  ]);
  if (!allowed) return new Response("You're going fast. Take a short break and try again.", { status: 429 });
  const { year, goal, experience } = onboarding.answers;

  try {
    const stream = await interviewerTurn(
      viewer,
      id,
      body.text !== undefined ? { text: String(body.text), viaVoice: !!body.viaVoice, ms: Number(body.ms) || undefined } : null,
      { year, goal, experience },
    );
    return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "error";
    const status = msg === "not_found" ? 404 : msg === "session_ended" || msg === "empty_answer" ? 409 : 500;
    if (status === 500) console.error(e);
    return new Response(msg, { status });
  }
}
