import { spend } from "@/lib/budget";
import { getViewer } from "@/lib/identity";
import { limitViewer } from "@/lib/rate-limit";
import { inInterview, sessionQuota } from "@/lib/voice/guard";
import { transcribe, voiceEnabled } from "@/lib/voice/elevenlabs";

// the recorder asks for 32 kbps opus, so 3 MB is ~12 minutes; a 128 kbps fallback still fits ~3 minutes
const MAX_BYTES = 3 * 1024 * 1024;

export async function POST(req: Request) {
  if (!voiceEnabled()) return Response.json({ error: "voice disabled" }, { status: 503 });
  const viewer = await getViewer();
  if (!(await limitViewer("stt", viewer, { user: 60, ip: 300, anonIp: 30 }))) return Response.json({ error: "Too many requests" }, { status: 429 });
  const sessionId = await inInterview(viewer);
  if (!sessionId) return Response.json({ error: "no interview in progress" }, { status: 403 });

  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: "missing audio" }, { status: 400 });
  if (audio.size > MAX_BYTES) return Response.json({ error: "audio too long" }, { status: 413 });
  // ~40 MB per interview is ~3 hours of 32 kbps speech: far beyond any real interview
  if (!sessionQuota(`stt:${sessionId}`, audio.size, 40 * 1024 * 1024) || !spend("stt", audio.size)) return Response.json({ error: "voice is busy today" }, { status: 503 });
  try {
    return Response.json({ text: await transcribe(audio) });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "transcription failed" }, { status: 502 });
  }
}
