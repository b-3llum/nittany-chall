import { spend } from "@/lib/budget";
import { getViewer } from "@/lib/identity";
import { limitViewer } from "@/lib/rate-limit";
import { inInterview, sessionQuota } from "@/lib/voice/guard";
import { ttsStream, voiceEnabled } from "@/lib/voice/elevenlabs";

const MAX_CHARS = 600;

export async function POST(req: Request) {
  if (!voiceEnabled()) return new Response("voice disabled", { status: 503 });
  const viewer = await getViewer();
  // replies are spoken sentence by sentence, so one interview makes a few dozen short requests
  if (!(await limitViewer("tts", viewer, { user: 300, ip: 1500, anonIp: 150 }))) return new Response("Too many requests", { status: 429 });
  const sessionId = await inInterview(viewer);
  if (!sessionId) return new Response("no interview in progress", { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { text?: string; previous?: string };
  // the model occasionally adds markdown (`-enc`, **bold**); don't read the symbols aloud
  const clean = (s: unknown) => (typeof s === "string" ? s.replace(/[`*_#>]+/g, "").trim() : "");
  const text = clean(body.text).slice(0, MAX_CHARS);
  if (!text) return new Response("missing text", { status: 400 });
  if (!sessionQuota(`tts:${sessionId}`, text.length, 12_000) || !spend("tts", text.length)) return new Response("voice is busy today", { status: 503 });
  try {
    const audio = await ttsStream(text, clean(body.previous).slice(0, 300) || undefined);
    return new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
  } catch (e) {
    console.error(e);
    return new Response("tts error", { status: 502 });
  }
}
