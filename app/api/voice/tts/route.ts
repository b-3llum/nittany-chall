import { getViewer } from "@/lib/identity";
import { rateLimit } from "@/lib/rate-limit";
import { ttsStream, voiceEnabled } from "@/lib/voice/elevenlabs";

export async function POST(req: Request) {
  if (!voiceEnabled()) return new Response("voice disabled", { status: 503 });
  const viewer = await getViewer();
  // replies are spoken sentence by sentence, so one interview makes a few dozen short requests
  if (!rateLimit(`tts:${viewer.user?.id ?? viewer.anonId}`, 300, 60 * 60 * 1000))
    return new Response("Too many requests", { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { text?: string; previous?: string };
  // the model occasionally adds markdown (`-enc`, **bold**); don't read the symbols aloud
  const clean = (s: unknown) => (typeof s === "string" ? s.replace(/[`*_#>]+/g, "").trim() : "");
  const text = clean(body.text);
  if (!text) return new Response("missing text", { status: 400 });
  try {
    const audio = await ttsStream(text.slice(0, 800), clean(body.previous) || undefined);
    return new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
  } catch (e) {
    console.error(e);
    return new Response("tts error", { status: 502 });
  }
}
