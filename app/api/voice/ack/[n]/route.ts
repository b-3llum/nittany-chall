import { ACKS } from "@/lib/voice/acks";
import { cachedClip, voiceEnabled } from "@/lib/voice/elevenlabs";

/** A short cached acknowledgement clip ("Mm-hm."). Same audio for everyone, so the browser may cache it too. */
export async function GET(_req: Request, ctx: { params: Promise<{ n: string }> }) {
  const n = Number((await ctx.params).n);
  if (!voiceEnabled()) return new Response("voice disabled", { status: 503 });
  if (!Number.isInteger(n) || n < 0 || n >= ACKS.length) return new Response("not found", { status: 404 });
  try {
    const audio = await cachedClip(ACKS[n]);
    return new Response(audio as BodyInit, { headers: { "content-type": "audio/mpeg", "cache-control": "public, max-age=86400" } });
  } catch (e) {
    console.error(e);
    return new Response("tts error", { status: 502 });
  }
}
