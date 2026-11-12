"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button, cx } from "@/components/ui";
import { endInterviewEarly, finishInterview } from "@/lib/interview/actions";
import { useRecorder } from "./use-recorder";

type Msg = { role: "interviewer" | "candidate"; text: string };
type Phase = "start" | "thinking" | "speaking" | "your-turn" | "listening" | "transcribing" | "ended" | "error";

const END = "\u0000END";

export function InterviewRoom({
  sessionId,
  interviewer,
  initial,
  ended: initiallyEnded,
  voiceAvailable,
  questionCount,
}: {
  sessionId: string;
  interviewer: { name: string; title: string; company: string };
  initial: Msg[];
  ended: boolean;
  voiceAvailable: boolean;
  questionCount: number;
}) {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [phase, setPhase] = useState<Phase>(initiallyEnded ? "ended" : "start");
  const [voice, setVoice] = useState(voiceAvailable);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const busy = useRef(false);
  const sendRef = useRef<(text: string | null, viaVoice?: boolean) => Promise<void>>(async () => {});
  const rec = useRecorder();

  useEffect(() => {
    // braces matter: newer browsers return a Promise from scrollIntoView, which React would treat as a cleanup fn
    void bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, phase]);

  const speak = useCallback(
    async (text: string) => {
      if (!voice) return;
      try {
        setPhase("speaking");
        const res = await fetch("/api/voice/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
        if (!res.ok) throw new Error();
        const url = URL.createObjectURL(await res.blob());
        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        audio.src = url;
        await audio.play();
        await new Promise<void>((r) => {
          audio.onended = () => r();
          audio.onerror = () => r();
        });
        URL.revokeObjectURL(url);
      } catch {
        /* voice is best-effort; transcript is always shown */
      }
    },
    [voice],
  );

  const listen = useCallback(async () => {
    setPhase("listening");
    const blob = await rec.record();
    if (!blob) {
      if (rec.status === "denied" || rec.status === "unsupported") setVoice(false);
      setPhase("your-turn");
      return;
    }
    setPhase("transcribing");
    const fd = new FormData();
    fd.append("audio", blob, "answer.webm");
    const res = await fetch("/api/voice/stt", { method: "POST", body: fd });
    const data = (await res.json().catch(() => ({}))) as { text?: string };
    if (!res.ok || !data.text) {
      setError("We couldn't hear that clearly. Try again, or type your answer.");
      setPhase("your-turn");
      return;
    }
    await sendRef.current(data.text, true);
  }, [rec]);

  const send = useCallback(
    async (text: string | null, viaVoice = false) => {
      if (busy.current) return;
      busy.current = true;
      setError(null);
      if (text) setMsgs((m) => [...m, { role: "candidate", text }]);
      setPhase("thinking");
      try {
        const res = await fetch(`/api/interview/${sessionId}/turn`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(text === null ? {} : { text, viaVoice }),
        });
        if (!res.ok || !res.body) throw new Error(await res.text());
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let full = "";
        setMsgs((m) => [...m, { role: "interviewer", text: "" }]);
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          full += decoder.decode(value, { stream: true });
          const shown = full.replace(END, "");
          setMsgs((m) => [...m.slice(0, -1), { role: "interviewer", text: shown }]);
        }
        const isEnd = full.includes(END);
        const said = full.replace(END, "").trim();
        busy.current = false;
        await speak(said);
        if (isEnd) setPhase("ended");
        else if (voice) void listen();
        else setPhase("your-turn");
      } catch (e) {
        busy.current = false;
        const m = e instanceof Error ? e.message : "";
        setError(m.includes("going fast") ? m : "Something went wrong. Please try again.");
        setPhase("error");
      }
    },
    [listen, sessionId, speak, voice],
  );

  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  async function begin() {
    // unlock audio + mic inside the click (browsers require a user gesture)
    audioRef.current = new Audio();
    audioRef.current.play().catch(() => {});
    let useVoice = voice;
    if (voice) {
      const s = await rec.ensureStream();
      if (!s) {
        useVoice = false;
        setVoice(false);
        setError("No microphone access, so you'll type your answers. You can allow the mic in your browser settings later.");
      }
    }
    if (msgs.length === 0) return send(null);
    if (msgs.at(-1)?.role === "interviewer" && useVoice) return void listen();
    setPhase("your-turn");
  }

  const answered = msgs.filter((m) => m.role === "candidate").length;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4 pt-[env(safe-area-inset-top,0px)]">
      <header className="flex items-center justify-between py-4">
        <div>
          <p className="t-label">{interviewer.name}</p>
          <p className="t-meta">{interviewer.title} · {interviewer.company}</p>
        </div>
        {voiceAvailable && phase !== "ended" ? (
          <button className="t-small text-ink-2 underline underline-offset-4" onClick={() => { rec.cancel(); setVoice((v) => !v); setPhase("your-turn"); }}>
            {voice ? "Type instead" : "Use voice"}
          </button>
        ) : null}
      </header>

      <ol className="flex flex-1 flex-col gap-5 pb-48 pt-4" aria-live="polite">
        {msgs.map((m, i) => (
          <li key={i} className={cx("enter-soft max-w-[85%] min-w-0", m.role === "candidate" && "self-end text-right")}>
            <p className="t-meta mb-1">{m.role === "interviewer" ? interviewer.name : "You"}</p>
            <p className={cx("t-body break-anywhere rounded-2xl px-4 py-3 text-left", m.role === "interviewer" ? "bg-paper-2" : "bg-accent text-accent-ink")}>
              {m.text || <span className="text-ink-2">…</span>}
            </p>
          </li>
        ))}
        <div ref={bottomRef} />
      </ol>

      <div className="fixed inset-x-0 bottom-0 border-t border-rule bg-paper">
        <div className="pb-safe mx-auto w-full max-w-2xl px-4 pt-4">
          {error ? <p role="alert" className="mb-3 t-small text-bad">{error}</p> : null}

          {phase === "start" && (
            <div className="flex flex-col items-center gap-3 text-center">
              <p className="t-body text-ink-2">
                {questionCount} questions. {voice ? "Answer out loud, like a real phone screen. We'll ask for your microphone." : "Type your answers."}
              </p>
              <Button onClick={begin} className="w-full sm:w-auto">{msgs.length ? "Resume interview" : "I'm ready"}</Button>
            </div>
          )}

          {(phase === "thinking" || phase === "speaking" || phase === "transcribing") && (
            <p className="t-small text-center text-ink-2" role="status">
              {phase === "thinking" ? `${interviewer.name} is thinking…` : phase === "speaking" ? `${interviewer.name} is speaking…` : "Got it…"}
            </p>
          )}

          {phase === "listening" && (
            <div className="flex flex-col items-center gap-3">
              <div className="flex h-8 items-center gap-1" aria-hidden>
                {Array.from({ length: 12 }).map((_, i) => (
                  // scaleY driven per frame from the mic level: no transition (it's already continuous), no layout
                  <span
                    key={i}
                    className="h-8 w-1.5 rounded-full bg-accent"
                    style={{ transform: `scaleY(${0.25 + Math.min(0.75, rec.level * (0.5 + ((i * 7) % 5) / 5))})` }}
                  />
                ))}
              </div>
              <p className="t-small text-ink-2" role="status">Listening. Take your time; we&apos;ll send when you pause.</p>
              <Button variant="secondary" onClick={rec.stop}>I&apos;m done answering</Button>
            </div>
          )}

          {(phase === "your-turn" || phase === "error") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (phase === "error" && !draft.trim()) return void send(null);
                if (!draft.trim()) return;
                const t = draft.trim();
                setDraft("");
                void send(t);
              }}
              className="flex flex-col gap-3"
            >
              {voice && phase === "your-turn" ? (
                <Button type="button" onClick={() => void listen()}>🎙️ Answer out loud</Button>
              ) : null}
              <div className="flex gap-2">
                <label htmlFor="answer" className="sr-only">Your answer</label>
                <textarea
                  id="answer"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  rows={2}
                  placeholder={voice ? "…or type it" : "Type your answer"}
                  className="flex-1 resize-none rounded-xl border border-rule bg-paper px-4 py-3 t-body outline-none focus:border-accent"
                />
                <Button type="submit" disabled={!draft.trim() && phase !== "error"}>{phase === "error" && !draft.trim() ? "Retry" : "Send"}</Button>
              </div>
            </form>
          )}

          {phase === "ended" && (
            <div className="flex flex-col items-center gap-3 text-center">
              <p className="t-card">That&apos;s the interview.</p>
              <Button
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const r = await finishInterview(sessionId);
                    if (r?.error) setError(r.error);
                  })
                }
              >
                {pending ? "Analyzing your answers…" : "See my results"}
              </Button>
            </div>
          )}

          {phase !== "ended" && phase !== "start" && answered >= 1 && (
            <div className="mt-3 text-center">
              <button
                className="t-meta underline underline-offset-4"
                disabled={pending}
                onClick={() => {
                  rec.cancel();
                  startTransition(async () => {
                    const r = await endInterviewEarly(sessionId);
                    if (r?.error) setError(r.error);
                    if (!r?.error?.startsWith("Answer")) setPhase("ended");
                  });
                }}
              >
                End interview and see results
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
