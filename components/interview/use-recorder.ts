"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Status = "idle" | "requesting" | "listening" | "denied" | "unsupported";

/**
 * Microphone recorder with simple voice-activity detection:
 * stops automatically after `silenceMs` of quiet once the person has started speaking.
 */
export function useRecorder({ silenceMs = 1800, maxMs = 120_000 } = {}) {
  const [status, setStatus] = useState<Status>("idle");
  const [level, setLevel] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const resolveRef = useRef<((b: Blob | null) => void) | null>(null);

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
    if (streamRef.current) return streamRef.current;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStatus("unsupported");
      return null;
    }
    setStatus("requesting");
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      setStatus("idle");
      return streamRef.current;
    } catch {
      setStatus("denied");
      return null;
    }
  }, []);

  /** Starts recording; resolves with the audio when the person stops talking (or `stop()` is called). */
  const record = useCallback(async (): Promise<Blob | null> => {
    const stream = await ensureStream();
    if (!stream) return null;

    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    recRef.current = rec;
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    const done = new Promise<Blob | null>((resolve) => {
      resolveRef.current = resolve;
      rec.onstop = () => {
        cleanup();
        setStatus("idle");
        resolve(chunks.length ? new Blob(chunks, { type: rec.mimeType || "audio/webm" }) : null);
      };
    });

    // voice activity detection
    const ctx = new AudioContext();
    ctxRef.current = ctx;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const started = performance.now();
    let spoke = false;
    let lastLoud = performance.now();

    const tick = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      setLevel(Math.min(1, rms * 12));
      const now = performance.now();
      if (rms > 0.02) {
        spoke = true;
        lastLoud = now;
      }
      if ((spoke && now - lastLoud > silenceMs) || now - started > maxMs) {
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

  return { status, level, record, stop, cancel, ensureStream };
}
