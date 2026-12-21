"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/icons";
import { Avatar, Button, cx } from "@/components/ui";
import { configureInterview, endInterviewEarly, finishInterview } from "@/lib/interview/actions";
import type { InterviewEvent } from "@/lib/interview/service";
import { plural } from "@/lib/format";
import {
  AnalyzingCard,
  CallAvatar,
  RichText,
  SegmentBar,
  SharedScreen,
  Steps,
  TranscribingBubble,
  TypingBubble,
  Waveform,
  clock,
  statusText,
  useNow,
  type Asked,
  type CallState,
} from "./parts";
import { Lobby, type LobbySettings } from "./lobby";
import { useRecorder } from "./use-recorder";
import { useSpeaker } from "./use-speaker";
import type { Track } from "@/lib/content/tracks";

type Interviewer = Track["interviewer"];
import { ACKS } from "@/lib/voice/acks";

export type RoomMsg = { role: "interviewer" | "candidate"; text: string; q?: number; voice?: boolean };
export type CurrentQ = { n: number; gapName: string; artifact?: string[] } | null;
export type RoomStage = "warmup" | "background" | "technical" | "close" | null;
const STAGE_LABEL: Record<Exclude<RoomStage, null | "technical">, string> = { warmup: "Getting to know you", background: "Your experience", close: "Your questions" };

type Phase = "setup" | "thinking" | "speaking" | "your-turn" | "listening" | "transcribing" | "ended" | "error" | "analyzing";

export function InterviewRoom({
  sessionId,
  interviewer,
  trackName,
  mini,
  initial,
  ended: initiallyEnded,
  voiceAvailable,
  settings,
  gaps,
  codeFriendly,
  current: initialCurrent,
  asked: initialAsked,
  stage: initialStage = null,
  job,
}: {
  sessionId: string;
  interviewer: Interviewer;
  trackName: string;
  mini: boolean;
  initial: RoomMsg[];
  ended: boolean;
  voiceAvailable: boolean;
  settings: LobbySettings;
  gaps: { key: string; name: string }[];
  codeFriendly: boolean;
  current: CurrentQ;
  asked: Asked[];
  stage?: RoomStage;
  /** set when this interview practices a saved job posting */
  job?: { title: string; company: string } | null;
}) {
  const [msgs, setMsgs] = useState<RoomMsg[]>(initial);
  const [phase, setPhase] = useState<Phase>(initiallyEnded ? "ended" : "setup");
  const [voice, setVoiceState] = useState(voiceAvailable);
  // async flows (send, listen) read the ref so a toggle takes effect immediately, not on the next render
  const voiceRef = useRef(voiceAvailable);
  const setVoice = (v: boolean) => {
    voiceRef.current = v;
    setVoiceState(v);
  };
  const [total, setTotal] = useState(settings.length);
  const [current, setCurrent] = useState<CurrentQ>(initialCurrent);
  const [stage, setStage] = useState<RoomStage>(initialStage);
  const [asked, setAsked] = useState<Asked[]>(initialAsked);
  const [draft, setDraft] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem(`gc-draft:${sessionId}`) ?? "";
    } catch {
      return "";
    }
  });
  const [codeMode, setCodeMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [turnAt, setTurnAt] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  const rec = useRecorder();
  const speaker = useSpeaker();
  const busy = useRef(false);
  const listenToken = useRef(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  const sendRef = useRef<(text: string | null, viaVoice?: boolean, ms?: number) => Promise<void>>(async () => {});
  const draftKey = `gc-draft:${sessionId}`;

  const live = phase !== "setup" && phase !== "ended" && phase !== "analyzing";
  const now = useNow(live);
  const callState: CallState =
    phase === "setup" ? "idle" : phase === "analyzing" || phase === "ended" ? "ended" : phase === "error" ? "your-turn" : phase === "speaking" && voice && !speaker.speaking ? "thinking" : phase;
  const lastInterviewer = [...msgs].reverse().findIndex((m) => m.role === "interviewer");
  const lastQIdx = lastInterviewer === -1 ? -1 : msgs.length - 1 - lastInterviewer;

  /* ── draft persistence (the composer never renders on the server, so reading storage in the initializer is safe) ── */
  useEffect(() => {
    try {
      if (draft) localStorage.setItem(draftKey, draft);
      else localStorage.removeItem(draftKey);
    } catch {}
  }, [draft, draftKey]);

  /* ── autoscroll + autogrow ── */
  useEffect(() => {
    void bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs.length, phase, current?.n]);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, Math.round(window.innerHeight * 0.4))}px`;
  }, [draft, codeMode, phase]);

  const listen = useCallback(async () => {
    const token = ++listenToken.current;
    setPhase("listening");
    setTurnAt(Date.now());
    const r = await rec.record();
    if (token !== listenToken.current) return; // cancelled (repeat, switch to typing, end)
    if (!r) {
      if (rec.status === "denied" || rec.status === "unsupported") setVoice(false);
      setPhase("your-turn");
      return;
    }
    if (r.ms < 400) {
      setError("We didn't catch anything. Try again, or type your answer.");
      setPhase("your-turn");
      return;
    }
    speaker.acknowledge(); // instant "Mm-hm." while the answer is transcribed and the reply is written
    setPhase("transcribing");
    const fd = new FormData();
    fd.append("audio", r.blob, "answer.webm");
    const res = await fetch("/api/voice/stt", { method: "POST", body: fd }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { text?: string } | undefined;
    if (token !== listenToken.current) return;
    if (!res?.ok || !data?.text) {
      setError("We couldn't hear that clearly. Try again, or type your answer.");
      setPhase("your-turn");
      return;
    }
    await sendRef.current(data.text, true, r.ms);
  }, [rec, speaker]);

  const send = useCallback(
    async (text: string | null, viaVoice = false, ms?: number) => {
      if (busy.current) return;
      busy.current = true;
      setError(null);
      if (text) setMsgs((m) => [...m, { role: "candidate", text, voice: viaVoice }]);
      setPhase("thinking");
      const voice = voiceRef.current;
      if (voice && !(viaVoice && text)) speaker.start(); // a spoken answer already started the reply with its acknowledgement
      let isEnd = false;
      try {
        const res = await fetch(`/api/interview/${sessionId}/turn`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(text === null ? {} : { text, viaVoice, ms }),
        });
        if (!res.ok || !res.body) throw new Error(await res.text());
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        let started = false;
        const apply = (e: InterviewEvent) => {
          if (e.t === "end") isEnd = true;
          else if (e.t === "stage") {
            setStage(e.stage);
            setCurrent(null);
            setMsgs((m) => (m.at(-1)?.role === "interviewer" ? m : [...m, { role: "interviewer", text: "" }]));
            started = true;
          }
          else if (e.t === "q") {
            setStage("technical");
            setCurrent({ n: e.n, gapName: e.gapName, artifact: e.artifact });
            setAsked((a) => (a.some((x) => x.n === e.n) ? a : [...a, { n: e.n, gapName: e.gapName }]));
            setTotal((t) => Math.max(t, e.n));
            setMsgs((m) => (m.at(-1)?.role === "interviewer" ? [...m.slice(0, -1), { ...m.at(-1)!, q: e.n }] : [...m, { role: "interviewer", text: "", q: e.n }]));
            started = true;
          } else {
            if (!started) {
              setMsgs((m) => [...m, { role: "interviewer", text: "" }]);
              started = true;
            }
            setPhase("speaking");
            setMsgs((m) => [...m.slice(0, -1), { ...m.at(-1)!, text: m.at(-1)!.text + e.v }]);
            if (voice) speaker.push(e.v);
          }
        };
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) if (line.trim()) apply(JSON.parse(line) as InterviewEvent);
        }
        if (buf.trim()) apply(JSON.parse(buf) as InterviewEvent);
        busy.current = false;
        if (voice) await speaker.finish();
        if (isEnd) setPhase("ended");
        else if (voiceRef.current) void listen();
        else {
          setPhase("your-turn");
          setTurnAt(Date.now());
        }
      } catch (e) {
        busy.current = false;
        speaker.stop();
        setMsgs((m) => (m.at(-1)?.role === "interviewer" && !m.at(-1)!.text ? m.slice(0, -1) : m));
        const m = e instanceof Error ? e.message : "";
        setError(m.includes("going fast") ? m : "Something went wrong. Please try again.");
        setPhase("error");
      }
    },
    [listen, sessionId, speaker],
  );

  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  async function begin(choice?: LobbySettings & { voice: boolean }) {
    // unlock audio + mic inside the click (browsers require a user gesture)
    speaker.unlock();
    let useVoice = choice ? choice.voice && voiceAvailable : voice;
    if (choice && msgs.length === 0) setTotal(mini ? 2 : choice.length);
    if (useVoice) {
      const s = await rec.ensureStream();
      if (!s) {
        useVoice = false;
        setError("No microphone access, so you'll type your answers. You can allow the mic in your browser settings later.");
      }
    }
    setVoice(useVoice);
    if (useVoice) speaker.preloadAcks(ACKS.length);
    setStartedAt(Date.now());
    if (msgs.length === 0) {
      // configureInterview must land before the first turn plans the questions
      if (choice) await configureInterview(sessionId, { length: choice.length, level: choice.level, focus: choice.focus, style: choice.style });
      return sendRef.current(null);
    }
    if (msgs.at(-1)?.role === "interviewer" && useVoice) return void listen();
    setPhase("your-turn");
    setTurnAt(Date.now());
  }

  function submitDraft() {
    const t = draft.trim();
    if (!t) return;
    const text = codeMode && !t.includes("```") ? "```\n" + t + "\n```" : t;
    setDraft("");
    void send(text);
  }

  function interrupt() {
    speaker.stop();
  }

  async function repeat() {
    const q = msgs[lastQIdx];
    if (!q) return;
    setFlash(lastQIdx);
    setTimeout(() => setFlash(null), 1400);
    document.getElementById(`m-${lastQIdx}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (!voice) return;
    listenToken.current++;
    rec.cancel();
    setPhase("speaking");
    await speaker.say(q.text);
    void listen();
  }

  function toggleVoice() {
    listenToken.current++;
    rec.cancel();
    speaker.stop();
    setVoice(!voiceRef.current);
    setPhase("your-turn");
    setTurnAt(Date.now());
  }

  function endEarly() {
    listenToken.current++;
    rec.cancel();
    speaker.stop();
    setPhase("analyzing"); // outside the transition, so it shows now rather than when the action finishes
    startTransition(async () => {
      const r = await endInterviewEarly(sessionId);
      if (r?.error) {
        setError(r.error);
        setPhase(r.error.startsWith("Answer") ? "your-turn" : "ended");
      }
    });
  }

  function results() {
    setPhase("analyzing");
    startTransition(async () => {
      const r = await finishInterview(sessionId);
      if (r?.error) {
        setError(r.error);
        setPhase("ended");
      }
    });
  }

  /* ── keyboard: Space finishes a spoken answer / skips speech, Esc interrupts ── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("textarea, input, select, [contenteditable]")) return;
      if (e.code === "Space" && phase === "listening" && rec.spoke) {
        e.preventDefault();
        rec.stop();
      } else if ((e.code === "Space" || e.key === "Escape") && phase === "speaking" && speaker.speaking) {
        e.preventDefault();
        interrupt();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const answered = msgs.filter((m) => m.role === "candidate").length;
  const words = draft.trim() ? draft.trim().split(/\s+/).length : 0;
  const answerMs = turnAt && (phase === "your-turn" || phase === "listening") ? now - turnAt : 0;
  const status = statusText(callState, interviewer.name, voice);
  const currentN = current?.n ?? 0;

  if (phase === "setup") {
    return (
      <Lobby
        interviewer={interviewer}
        trackName={trackName}
        mini={mini}
        resume={msgs.length > 0}
        voiceAvailable={voiceAvailable}
        initial={settings}
        gaps={gaps}
        job={job}
        rec={rec}
        onStart={(c) => void begin(c)}
      />
    );
  }

  return (
    <div className="frame-glow min-h-dvh lg:grid lg:grid-cols-[320px_minmax(0,1fr)]">
      {/* ── Call panel (desktop) ── */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-4 lg:p-4">
        <div className="flex flex-1 flex-col rounded-card border border-rule bg-paper p-5 shadow-[var(--shadow)]">
          <Link href={mini ? "/" : "/interviews"} className="t-meta inline-flex items-center gap-1 hover:text-ink"><Icon name="left" size={14} />Leave</Link>
          <div className="mt-6 flex flex-col items-center text-center">
            <CallAvatar name={interviewer.name} state={callState} />
            <p className="t-card mt-5">{interviewer.name}</p>
            <p className="t-meta">AI interviewer</p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-paper-2 px-3 py-1 text-[12px] font-medium" role="status">
              <span className={cx("size-1.5 rounded-full", callState === "listening" ? "pulse-dot bg-bad" : callState === "ended" ? "bg-mint" : "pulse-dot bg-accent")} />
              {status}
            </p>
            {callState === "listening" ? <Waveform level={rec.level} className="mt-4" /> : null}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-paper-2 px-3 py-2">
              <p className="t-eyebrow">Elapsed</p>
              <p className="t-num text-[17px] font-semibold">{clock(startedAt ? now - startedAt : 0)}</p>
            </div>
            <div className="rounded-xl bg-paper-2 px-3 py-2">
              <p className="t-eyebrow">This answer</p>
              <p className={cx("t-num text-[17px] font-semibold", answerMs > 150_000 && "text-warn")}>{answerMs ? clock(answerMs) : "–"}</p>
            </div>
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-baseline justify-between">
              <p className="t-eyebrow">Questions</p>
              <p className="t-meta t-num">{Math.min(asked.length, total)}/{total}</p>
            </div>
            <Steps total={total} asked={asked} current={currentN} done={phase === "ended" || phase === "analyzing"} />
          </div>

          <div className="mt-auto flex flex-col gap-2 pt-5">
            {voiceAvailable && live ? (
              <Button variant="secondary" size="sm" onClick={toggleVoice}>
                <span key={voice ? "k" : "m"} className="swap"><Icon name={voice ? "keyboard" : "mic"} size={15} /></span>
                {voice ? "Type instead" : "Use voice"}
              </Button>
            ) : null}
            {live && answered >= 1 ? (
              <Button variant="ghost" size="sm" disabled={pending} onClick={endEarly}>End interview and see results</Button>
            ) : null}
          </div>
        </div>
      </aside>

      {/* ── Conversation ── */}
      <main className="flex min-h-dvh min-w-0 flex-col">
        {/* mobile header */}
        <header className="sticky top-0 z-10 border-b border-rule bg-paper/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))] backdrop-blur lg:hidden">
          <div className="flex items-center gap-3">
            <CallAvatar name={interviewer.name} state={callState} size={40} />
            <div className="min-w-0 flex-1">
              <p className="t-label truncate">{interviewer.name}<span className="font-normal text-ink-2">, AI interviewer</span></p>
              <p className="t-meta truncate">{status}</p>
            </div>
            <span className="t-num rounded-full bg-paper-2 px-2.5 py-1 text-[12px] font-medium">{clock(startedAt ? now - startedAt : 0)}</span>
          </div>
          <div className="mt-3"><SegmentBar total={total} current={currentN} done={phase === "ended" || phase === "analyzing"} /></div>
        </header>

        {/* question header */}
        <div className="mx-auto w-full max-w-3xl px-4 pt-5 md:px-8 md:pt-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="t-eyebrow">{stage && stage !== "technical" ? STAGE_LABEL[stage] : current ? `Question ${current.n} of ${total}` : `${plural(total, "question")}`}</span>
            {current?.gapName ? <span className="rounded-full bg-lilac-soft px-2.5 py-0.5 text-[12px] font-medium text-lilac">{current.gapName}</span> : null}
            <span className="hidden flex-1 lg:block" />
            <div className="hidden w-48 lg:block"><SegmentBar total={total} current={currentN} done={phase === "ended" || phase === "analyzing"} /></div>
          </div>
          {current?.artifact?.length && phase !== "analyzing" ? (
            <div className="mt-4" key={current.n}><SharedScreen lines={current.artifact} label={current.gapName} /></div>
          ) : null}
        </div>

        {/* screen readers hear each finished interviewer message once, not every streamed fragment */}
        <p className="sr-only" aria-live="polite">
          {(phase === "your-turn" || phase === "listening" || phase === "ended") && lastQIdx >= 0 ? `${interviewer.name}: ${msgs[lastQIdx].text}` : ""}
        </p>
        <ol className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 pb-8 pt-5 md:px-8" aria-label="Conversation">
          {msgs.map((m, i) => {
            const me = m.role === "candidate";
            return (
              <li key={i} id={`m-${i}`} data-role={m.role} className={cx("enter-soft flex min-w-0 items-end gap-2.5", me && "flex-row-reverse")}>
                {me ? null : <Avatar name={interviewer.name} size={28} tone="lilac" />}
                <div className={cx("flex min-w-0 max-w-[85%] flex-col", me && "items-end")}>
                  {m.q ? <p className="t-meta mb-1">Question {m.q}</p> : null}
                  <div
                    className={cx(
                      "t-body break-anywhere rounded-2xl px-4 py-3 transition-shadow duration-300",
                      me ? "rounded-br-md bg-ink text-paper" : "rounded-bl-md bg-paper text-ink shadow-[var(--shadow)]",
                      flash === i && "ring-2 ring-accent",
                    )}
                  >
                    {m.text ? <RichText text={m.text} /> : <span className="dots text-ink-3"><span /><span /><span /></span>}
                    {me && m.voice ? <Icon name="mic" size={12} className="ml-1.5 inline opacity-60" /> : null}
                  </div>
                </div>
              </li>
            );
          })}
          {phase === "thinking" && msgs.at(-1)?.role !== "interviewer" ? <TypingBubble name={interviewer.name} /> : null}
          {phase === "transcribing" ? <TranscribingBubble /> : null}
          <div ref={bottomRef} />
        </ol>

        {/* ── Composer / controls ── */}
        <div className="sticky bottom-0 z-10 border-t border-rule bg-paper/95 backdrop-blur">
          <div className="pb-safe mx-auto w-full max-w-3xl px-4 pt-3 md:px-8">
            {error ? <p role="alert" className="mb-2 t-small text-bad">{error}</p> : null}

            {phase === "analyzing" ? <div className="pb-2"><AnalyzingCard /></div> : null}

            {(phase === "thinking" || phase === "speaking") && (
              <div className="flex items-center justify-between gap-3 py-1">
                <p className="t-small text-ink-2" role="status">{status}…</p>
                {voice && speaker.speaking ? (
                  <Button variant="secondary" size="sm" onClick={interrupt} title="Space or Esc">
                    <Icon name="skip" size={14} />Skip to my answer
                  </Button>
                ) : null}
              </div>
            )}

            {phase === "listening" && (
              <div className="flex flex-col items-center gap-2 py-1">
                <Waveform level={rec.level} bars={28} />
                <p className="t-small text-center text-ink-2" role="status">
                  {rec.spoke ? "Listening… pause when you're done, or press Space." : "Go ahead, we're listening."}
                  <span className="t-num ml-2 text-ink-3">{clock(answerMs)}</span>
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="sm" onClick={rec.stop} disabled={!rec.spoke}><Icon name="check" size={14} />I&apos;m done</Button>
                  <Button size="sm" variant="secondary" onClick={() => void repeat()}><Icon name="repeat" size={14} />Repeat question</Button>
                  <Button size="sm" variant="ghost" onClick={toggleVoice} className="lg:hidden"><Icon name="keyboard" size={14} />Type</Button>
                </div>
              </div>
            )}

            {phase === "transcribing" && <p className="t-small py-2 text-center text-ink-2" role="status">Catching every word…</p>}

            {(phase === "your-turn" || phase === "error") && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (phase === "error" && !draft.trim()) return void send(null);
                  submitDraft();
                }}
                className="flex flex-col gap-2"
              >
                <div className={cx("rounded-2xl border bg-paper transition-colors focus-within:border-accent", codeMode ? "border-accent/50" : "border-rule")}>
                  <label htmlFor="answer" className="sr-only">Your answer</label>
                  <textarea
                    id="answer"
                    ref={boxRef}
                    value={draft}
                    autoFocus={!voice}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (speaker.speaking) interrupt();
                    }}
                    onKeyDown={(e) => {
                      const send_ = e.key === "Enter" && (codeMode ? e.metaKey || e.ctrlKey : !e.shiftKey);
                      if (send_) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      } else if (codeMode && e.key === "Tab" && !e.shiftKey) {
                        e.preventDefault();
                        const el = e.currentTarget;
                        const { selectionStart: s, selectionEnd: en } = el;
                        setDraft(draft.slice(0, s) + "  " + draft.slice(en));
                        requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
                      }
                    }}
                    rows={codeMode ? 4 : 2}
                    placeholder={codeMode ? "Write code or pseudocode. Ctrl+Enter to send." : voice ? "…or type your answer" : "Type your answer. Enter to send, Shift+Enter for a new line."}
                    className={cx("block w-full resize-none rounded-2xl bg-transparent px-4 pt-3 outline-none", codeMode ? "font-mono text-[16px] leading-[1.7] md:text-[15px]" : "t-body")}
                  />
                  <div className="flex items-center gap-1.5 px-2 pb-2">
                    {codeFriendly || codeMode ? (
                      <button
                        type="button"
                        onClick={() => setCodeMode((c) => !c)}
                        aria-pressed={codeMode}
                        className={cx("press hit inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium", codeMode ? "bg-accent-soft text-accent" : "text-ink-2 hover:bg-paper-2")}
                      >
                        <Icon name="code" size={14} />Code
                      </button>
                    ) : null}
                    <button type="button" onClick={() => void repeat()} className="press hit inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-ink-2 hover:bg-paper-2">
                      <Icon name="repeat" size={14} />Repeat question
                    </button>
                    {voice ? (
                      <button type="button" onClick={() => void listen()} className="press hit inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-ink-2 hover:bg-paper-2">
                        <Icon name="mic" size={14} />Answer out loud
                      </button>
                    ) : null}
                    <span className="flex-1" />
                    <span className={cx("t-num hidden text-[12px] sm:inline", words === 0 ? "text-ink-3" : words < 25 ? "text-warn" : words > 250 ? "text-warn" : "text-good")}>
                      {words ? `${plural(words, "word")}` : "Aim for 60–150 words"}
                    </span>
                    <Button type="submit" size="sm" disabled={!draft.trim() && phase !== "error"} className="ml-1.5">
                      {phase === "error" && !draft.trim() ? "Retry" : <>Send<Icon name="send" size={14} /></>}
                    </Button>
                  </div>
                </div>
              </form>
            )}

            {phase === "ended" && (
              <div className="flex flex-col items-center gap-3 py-2 text-center">
                <p className="t-card">That&apos;s the interview.</p>
                <p className="t-small text-ink-2">{plural(answered, "answer")} in {clock(startedAt ? now - startedAt : 0)}. Your report shows model answers for every question.</p>
                <Button disabled={pending} onClick={results}>See my results<Icon name="arrow" size={16} /></Button>
              </div>
            )}

            {live && answered >= 1 ? (
              <div className="mt-2 flex items-center justify-center gap-4 lg:hidden">
                {voiceAvailable && phase !== "listening" ? (
                  <button className="t-meta underline underline-offset-4" onClick={toggleVoice}>{voice ? "Type instead" : "Use voice"}</button>
                ) : null}
                <button className="t-meta underline underline-offset-4" disabled={pending} onClick={endEarly}>End interview and see results</button>
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
