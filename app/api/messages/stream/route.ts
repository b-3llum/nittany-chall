import { getViewer } from "@/lib/identity";
import { liveSnapshot } from "@/lib/messages";
import { touchPresence } from "@/lib/notify";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Live updates for messaging over Server-Sent Events. One open stream per tab: it checks for changes every 2 s and
 * pushes only when something changed, plus a heartbeat so proxies keep the connection open.
 * ?thread=<id> follows an open conversation (the page marks messages read itself, only while it's visible).
 * ?after=<ms> sends that conversation's messages newer than what the page already shows.
 */
export async function GET(req: Request) {
  const viewer = await getViewer();
  if (!viewer.user) return new Response("sign in", { status: 401 });
  const me = viewer.user.id;
  if (!rateLimit(`sse:${me}`, 120, 10 * 60 * 1000)) return new Response("slow down", { status: 429 });

  const url = new URL(req.url);
  const thread = url.searchParams.get("thread") || null;
  let after = new Date(Number(url.searchParams.get("after")) || Date.now());
  const sent = new Set<string>();
  const enc = new TextEncoder();
  let last = "";
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const push = (s: string) => {
        if (!closed) controller.enqueue(enc.encode(s));
      };
      push("retry: 3000\n\n");
      let beats = 0;
      while (!closed && !req.signal.aborted) {
        try {
          touchPresence(me);
          const snap = await liveSnapshot(me, thread, after);
          if (snap.thread) {
            snap.thread.messages = snap.thread.messages.filter((m) => !sent.has(m.id));
            for (const m of snap.thread.messages) {
              sent.add(m.id);
              after = new Date(Math.max(after.getTime(), new Date(m.at).getTime()));
            }
          }
          // push when anything besides the (already filtered) new messages changed, or when there are new messages
          const key = JSON.stringify({ ...snap, thread: snap.thread ? { ...snap.thread, messages: [] } : undefined });
          if (key !== last || snap.thread?.messages.length) {
            last = key;
            push(`data: ${JSON.stringify(snap)}\n\n`);
          } else if (++beats % 7 === 0) {
            push(": ping\n\n"); // keeps proxies from closing an idle stream
          }
        } catch (e) {
          console.error("[sse]", e);
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      try {
        controller.close();
      } catch {}
    },
    cancel() {
      closed = true;
    },
  });
  req.signal.addEventListener("abort", () => (closed = true));

  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no" },
  });
}
