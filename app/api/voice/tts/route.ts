import { getViewer } from "@/lib/identity";
import { rateLimit } from "@/lib/rate-limit";
import { ttsStream, voiceEnabled } from "@/lib/voice/elevenlabs";

export async function POST(req: Request) {
  if (!voiceEnabled()) return new Response("voice disabled", { status: 503 });
  const viewer = await getViewer();
  if (!rateLimit(`tts:${viewer.user?.id ?? viewer.anonId}`, 60, 60 * 60 * 1000))
    return new Response("Too many requests", { status: 429 });

  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  if (!text?.trim()) return new Response("missing text", { status: 400 });
  try {
    const audio = await ttsStream(text.slice(0, 800));
    return new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
  } catch (e) {
    console.error(e);
    return new Response("tts error", { status: 502 });
  }
}
