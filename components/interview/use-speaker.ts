"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Speaks the interviewer's reply while it is still being written: text is cut into sentences, each sentence's audio
 * is fetched as soon as it's complete (in parallel), and clips play back to back. The first sentence goes out early
 * so the voice starts within about a second. `stop()` interrupts immediately.
 */
export function useSpeaker() {
  const [speaking, setSpeaking] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  const pending = useRef("");
  const sent = useRef("");
  const queue = useRef<Promise<string | null>[]>([]);
  const loop = useRef<Promise<void> | null>(null);
  const cut = useRef<(() => void) | null>(null);

  /** Call inside a click: browsers only allow audio that a user gesture started. */
  const unlock = useCallback(() => {
    audio.current ??= new Audio();
    audio.current.muted = true;
    audio.current.play().catch(() => {}).finally(() => audio.current && (audio.current.muted = false));
  }, []);

  const fetchClip = (text: string, previous: string, t: number) =>
    fetch("/api/voice/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, previous }) })
      .then(async (r) => (r.ok && t === turn.current ? URL.createObjectURL(await r.blob()) : null))
      .catch(() => null);

  const play = (url: string) =>
    new Promise<void>((resolve) => {
      const a = (audio.current ??= new Audio());
      const done = () => {
        cut.current = null;
        URL.revokeObjectURL(url);
        resolve();
      };
      cut.current = done;
      a.onended = done;
      a.onerror = done;
      a.src = url;
      a.play().catch(done);
    });

  const run = useCallback(async (t: number) => {
    setSpeaking(true);
    while (queue.current.length && t === turn.current) {
      const url = await queue.current.shift()!;
      if (url && t === turn.current) await play(url);
      else if (url) URL.revokeObjectURL(url);
    }
    if (t === turn.current) {
      setSpeaking(false);
      loop.current = null; // a stale loop must not clear a newer one
    }
  }, []);

  const enqueue = useCallback(
    (seg: string) => {
      const t = turn.current;
      queue.current.push(fetchClip(seg, sent.current, t));
      sent.current += seg;
      loop.current ??= run(t);
    },
    [run],
  );

  /** Sends every complete sentence in the buffer (or everything, when the reply is done). */
  const flush = useCallback(
    (final: boolean) => {
      const buf = pending.current;
      if (final) {
        if (buf.trim()) enqueue(buf);
        pending.current = "";
        return;
      }
      const min = sent.current ? 90 : 16; // first clip early, later clips a bit longer (fewer requests, smoother)
      let end = -1;
      for (const m of buf.matchAll(/[.?!…](["')\]]?)\s+/g)) if (m.index! + m[0].length >= min) end = m.index! + m[0].length;
      if (end > 0) {
        enqueue(buf.slice(0, end));
        pending.current = buf.slice(end);
      }
    },
    [enqueue],
  );

  /** Starts a new reply (cancels anything still playing). */
  const start = useCallback(() => {
    turn.current++;
    cut.current?.();
    audio.current?.pause();
    queue.current = [];
    pending.current = "";
    sent.current = "";
    loop.current = null;
    setSpeaking(false);
  }, []);

  const push = useCallback(
    (text: string) => {
      pending.current += text;
      flush(false);
    },
    [flush],
  );

  /** Resolves when everything pushed so far has been spoken (or speech was stopped). */
  const finish = useCallback(async () => {
    flush(true);
    while (loop.current) await loop.current;
  }, [flush]);

  const stop = useCallback(() => {
    turn.current++;
    queue.current = [];
    pending.current = "";
    audio.current?.pause();
    cut.current?.();
    loop.current = null;
    setSpeaking(false);
  }, []);

  const say = useCallback(
    async (text: string) => {
      start();
      push(text);
      await finish();
    },
    [finish, push, start],
  );

  return { speaking, unlock, start, push, finish, stop, say };
}
