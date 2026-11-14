"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Status = "idle" | "requesting" | "listening" | "denied" | "unsupported";
export type Recording = { blob: Blob; ms: number };

/**
 * Microphone recorder with voice-activity detection that adapts to the room:
 * it measures the background noise for the first moments, then stops after `silenceMs` of quiet once the person has
 * spoken. Returns the audio plus how long they actually spoke (for pace stats).
 */
export function useRecorder({ silenceMs = 1300, maxMs = 180_000 } = {}) {
  const [status, setStatus] = useState<Status>("idle");
  const [level, setLevel] = useState(0);
  const [spoke, setSpoke] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const resolveRef = useRef<((r: Recording | null) => void) | null>(null);

  const cleanup = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setLevel(0);
  }, []);

  useEffect(
    () => () => {
      cleanup();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [cleanup],
  );

  const ensureStream = useCallback(async () => {
    if (streamRef.current?.active) return streamRef.current;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStatus("unsupported");
      return null;
    }
    setStatus("requesting");
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      setStatus("idle");
      return streamRef.current;
    } catch {
      setStatus("denied");
      return null;
    }
  }, []);

  /** Live mic meter without recording (for the mic check in the lobby). Returns a stop function. */
  const monitor = useCallback(async () => {
    const stream = await ensureStream();
    if (!stream) return () => {};
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    let raf = 0;
    const tick = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 12));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ctx.close().catch(() => {});
      setLevel(0);
    };
  }, [ensureStream]);

  /** Starts recording; resolves when the person stops talking (or `stop()` is called). */
  const record = useCallback(async (): Promise<Recording | null> => {
    const stream = await ensureStream();
    if (!stream) return null;

    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
    // 32 kbps is plenty for speech and keeps uploads small (the server caps them at 3 MB)
    const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32_000 });
    recRef.current = rec;
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    const t0 = performance.now();
    let firstLoud = 0;
    let lastLoud = 0;
    let loudFrames = 0;

    const done = new Promise<Recording | null>((resolve) => {
      resolveRef.current = resolve;
      rec.onstop = () => {
        cleanup();
        setStatus("idle");
        const ms = firstLoud ? Math.max(0, (lastLoud || performance.now()) - firstLoud) : 0;
        resolve(chunks.length ? { blob: new Blob(chunks, { type: rec.mimeType || "audio/webm" }), ms } : null);
      };
    });

    const ctx = new AudioContext();
    ctxRef.current = ctx;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    let floor = 0.008; // running estimate of background noise
    setSpoke(false);

    const tick = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      setLevel(Math.min(1, rms * 12));
      const now = performance.now();
      const threshold = Math.max(0.015, floor * 2.8);
      if (rms > threshold) {
        // need a few loud frames in a row so a cough or click doesn't count as speech
        if (++loudFrames >= 3) {
          if (!firstLoud) {
            firstLoud = now;
            setSpoke(true);
          }
          lastLoud = now;
        }
      } else {
        loudFrames = 0;
        floor = floor * 0.97 + rms * 0.03; // adapt to the room while quiet
      }
      // longer answers earn a little more patience before we cut in
      const patience = silenceMs + (firstLoud && now - firstLoud > 20_000 ? 400 : 0);
      if ((firstLoud && now - lastLoud > patience) || now - t0 > maxMs) {
        if (rec.state === "recording") rec.stop();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rec.start(250);
    setStatus("listening");
    rafRef.current = requestAnimationFrame(tick);
    return done;
  }, [cleanup, ensureStream, maxMs, silenceMs]);

  const stop = useCallback(() => {
    if (recRef.current?.state === "recording") recRef.current.stop();
  }, []);

  const cancel = useCallback(() => {
    if (recRef.current?.state === "recording") {
      recRef.current.ondataavailable = null;
      recRef.current.onstop = null;
      recRef.current.stop();
    }
    cleanup();
    setStatus("idle");
    resolveRef.current?.(null);
  }, [cleanup]);

  return { status, level, spoke, record, stop, cancel, ensureStream, monitor };
}
