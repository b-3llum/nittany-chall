import { getViewer } from "@/lib/identity";
import { rateLimit } from "@/lib/rate-limit";
import { transcribe, voiceEnabled } from "@/lib/voice/elevenlabs";

const MAX_BYTES = 8 * 1024 * 1024; // ~4 min of opus audio

export async function POST(req: Request) {
  if (!voiceEnabled()) return Response.json({ error: "voice disabled" }, { status: 503 });
  const viewer = await getViewer();
  if (!rateLimit(`stt:${viewer.user?.id ?? viewer.anonId}`, 60, 60 * 60 * 1000))
    return Response.json({ error: "Too many requests" }, { status: 429 });

  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: "missing audio" }, { status: 400 });
  if (audio.size > MAX_BYTES) return Response.json({ error: "audio too long" }, { status: 413 });
  try {
    return Response.json({ text: await transcribe(audio) });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "transcription failed" }, { status: 502 });
  }
}
