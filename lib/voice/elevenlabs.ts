import "server-only";

const BASE = "https://api.elevenlabs.io/v1";

function key() {
  const k = process.env.ELEVENLABS_API_KEY;
  if (!k) throw new Error("ELEVENLABS_API_KEY is not set");
  return k;
}

export const voiceEnabled = () => Boolean(process.env.ELEVENLABS_API_KEY);

/** Streams MP3 audio for the given text. */
/** `previous` is the text already spoken in this turn, so sentence-by-sentence audio keeps a natural intonation. */
export async function ttsStream(text: string, previous?: string): Promise<ReadableStream<Uint8Array>> {
  const voiceId = process.env.ELEVENLABS_VOICE_ID ?? "21m00Tcm4TlvDq8ikWAM";
  const res = await fetch(`${BASE}/text-to-speech/${voiceId}/stream?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": key(), "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({
      text,
      ...(previous ? { previous_text: previous.slice(-400) } : {}),
      model_id: process.env.ELEVENLABS_TTS_MODEL ?? "eleven_flash_v2_5",
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    }),
  });
  if (!res.ok || !res.body) throw new Error(`TTS failed: ${res.status} ${await res.text().catch(() => "")}`);
  return res.body;
}

/** Short fixed phrases (acknowledgements) are synthesized once per server and kept in memory. */
const clipCache = new Map<string, Promise<Uint8Array>>();
export function cachedClip(text: string): Promise<Uint8Array> {
  let p = clipCache.get(text);
  if (!p) {
    p = ttsStream(text)
      .then((s) => new Response(s).arrayBuffer())
      .then((b) => new Uint8Array(b));
    p.catch(() => clipCache.delete(text)); // don't cache failures
    clipCache.set(text, p);
  }
  return p;
}

export async function transcribe(audio: Blob): Promise<string> {
  const form = new FormData();
  form.append("model_id", process.env.ELEVENLABS_STT_MODEL ?? "scribe_v1");
  form.append("file", audio, "answer.webm");
  form.append("tag_audio_events", "false");
  const res = await fetch(`${BASE}/speech-to-text`, { method: "POST", headers: { "xi-api-key": key() }, body: form });
  if (!res.ok) throw new Error(`STT failed: ${res.status} ${await res.text().catch(() => "")}`);
  const data = (await res.json()) as { text?: string };
  return (data.text ?? "").trim();
}
