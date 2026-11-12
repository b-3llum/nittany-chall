import { getViewer } from "@/lib/identity";
import { interviewerTurn } from "@/lib/interview/service";
import { loadOnboarding } from "@/lib/onboarding/store";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: Request, ctx: RouteContext<"/api/interview/[id]/turn">) {
  const { id } = await ctx.params;
  const viewer = await getViewer();
  if (!rateLimit(`turn:${viewer.user?.id ?? viewer.anonId}`, 80, 60 * 60 * 1000))
    return new Response("You're going fast. Take a short break and try again.", { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { text?: string; viaVoice?: boolean; ms?: number };
  const onboarding = await loadOnboarding(viewer);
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
