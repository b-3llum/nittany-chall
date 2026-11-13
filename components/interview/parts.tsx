"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Avatar, cx } from "@/components/ui";

export type CallState = "idle" | "thinking" | "speaking" | "listening" | "transcribing" | "your-turn" | "ended";

/** The interviewer's portrait, with a halo that shows what's happening on the call. */
export function CallAvatar({ name, state, size = 104 }: { name: string; state: CallState; size?: number }) {
  return (
    <span className="relative inline-flex text-lilac" style={{ width: size, height: size }}>
      {state === "speaking" ? (
        <>
          <span className="halo" />
          <span className="halo h2" />
          <span className="halo h3" />
        </>
      ) : null}
      {state === "thinking" || state === "transcribing" ? <span className="orbit" /> : null}
      <span className={cx("relative rounded-full transition-transform duration-300 ease-[var(--ease-out)]", state === "speaking" && "scale-[1.03]")}>
        <Avatar name={name} size={size} tone="lilac" />
      </span>
    </span>
  );
}

export const statusText = (state: CallState, name: string, voice: boolean) =>
  ({
    idle: "Ready when you are",
    thinking: `${name} is thinking`,
    speaking: voice ? `${name} is speaking` : `${name} is typing`,
    listening: "Listening to you",
    transcribing: "Catching every word",
    "your-turn": "Your turn",
    ended: "Interview complete",
  })[state];

/** Mic level bars. Driven per frame from the mic level, so no CSS transition. */
export function Waveform({ level, bars = 18, className }: { level: number; bars?: number; className?: string }) {
  return (
    <div className={cx("flex h-10 items-center gap-[3px]", className)} aria-hidden>
      {Array.from({ length: bars }).map((_, i) => {
        const shape = 0.45 + 0.55 * Math.sin(((i + 1) / (bars + 1)) * Math.PI);
        return (
          <span
            key={i}
            className="h-10 w-[4px] rounded-full bg-accent"
            style={{ transform: `scaleY(${Math.max(0.12, Math.min(1, level * shape * (0.7 + ((i * 7) % 5) / 8)))})` }}
          />
        );
      })}
    </div>
  );
}

export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Ticks once a second while `running`. */
export function useNow(running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);
  return now;
}

export type Asked = { n: number; gapName: string };

/** Question steps: done, current, upcoming (skills stay hidden until asked). */
export function Steps({ total, asked, current, done }: { total: number; asked: Asked[]; current: number; done: boolean }) {
  return (
    <ol className="flex flex-col gap-1.5">
      {Array.from({ length: total }).map((_, i) => {
        const n = i + 1;
        const a = asked.find((x) => x.n === n);
        const state = done || n < current ? "done" : n === current ? "now" : "next";
        return (
          <li key={n} className={cx("flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors", state === "now" && "bg-lilac-soft")}>
            <span
              className={cx(
                "inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold t-num",
                state === "done" ? "bg-mint-soft text-mint" : state === "now" ? "bg-ink text-paper" : "bg-paper-3 text-ink-3",
              )}
            >
              {state === "done" ? <Icon name="check" size={12} /> : n}
            </span>
            <span className={cx("min-w-0 truncate text-[13px]", state === "next" ? "text-ink-3" : "font-medium")}>
              {a?.gapName || (state === "next" ? "Up next" : "In progress")}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function SegmentBar({ total, current, done }: { total: number; current: number; done: boolean }) {
  return (
    <div className="flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done ? total : Math.max(0, current - 1)} aria-label="Interview progress">
      {Array.from({ length: total }).map((_, i) => {
        const fill = done || i + 1 < current ? 1 : i + 1 === current ? 0.5 : 0;
        return (
          <span key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-3">
            <span className="grow-x block h-full w-full rounded-full bg-accent" style={{ transform: `scaleX(${fill})` }} />
          </span>
        );
      })}
    </div>
  );
}

/** What the interviewer is "screen sharing" for the current question. */
export function SharedScreen({ lines, label }: { lines: string[]; label?: string }) {
  return (
    <figure className="enter overflow-hidden rounded-2xl border border-rule bg-paper shadow-[var(--shadow)]">
      <figcaption className="flex items-center gap-2 border-b border-rule bg-paper-2 px-3.5 py-2 text-[12px] text-ink-2">
        <span className="size-2 rounded-full bg-rose/70" />
        <span className="size-2 rounded-full bg-lemon/70" />
        <span className="size-2 rounded-full bg-mint/70" />
        <Icon name="monitor" size={13} className="ml-1.5" />
        <span className="font-medium">On your screen</span>
        {label ? <span className="truncate text-ink-3">· {label}</span> : null}
      </figcaption>
      <pre className="scroll-quiet max-h-[38vh] overflow-auto px-4 py-3 font-mono text-[14px] leading-[1.7] md:text-[15px] text-ink">{lines.join("\n")}</pre>
    </figure>
  );
}

/** Renders text with ``` fenced blocks as code. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/```[a-z]*\n?/i);
  if (parts.length < 3) return <>{text}</>;
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <pre key={i} className="my-1.5 overflow-x-auto rounded-lg bg-black/15 px-3 py-2 font-mono text-[14px] leading-[1.7] md:text-[15px]">{p.replace(/\n$/, "")}</pre>
        ) : p.trim() ? (
          <span key={i} className="whitespace-pre-line">{p.trim()}</span>
        ) : null,
      )}
    </>
  );
}

/** "Dana is composing" bubble. */
export function TypingBubble({ name }: { name: string }) {
  return (
    <li className="enter-soft flex items-end gap-2.5">
      <Avatar name={name} size={28} tone="lilac" />
      <span className="inline-flex items-center rounded-2xl rounded-bl-md bg-paper-2 px-4 py-3.5 text-ink-2" role="status" aria-label={`${name} is thinking`}>
        <span className="dots"><span /><span /><span /></span>
      </span>
    </li>
  );
}

/** Your answer being transcribed: a shimmering bubble on your side. */
export function TranscribingBubble() {
  return (
    <li className="enter-soft flex justify-end">
      <span className="skeleton block h-12 w-56 rounded-2xl rounded-br-md bg-accent/25" role="status" aria-label="Transcribing your answer" />
    </li>
  );
}

const ANALYZE_STEPS = ["Reading your answers", "Checking them against what interviewers look for", "Scoring each skill", "Finding your #1 gap", "Writing model answers for each question"];

/** Shown while the report is generated (5–15 s): steps tick through so the wait feels like progress. */
export function AnalyzingCard() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => Math.min(ANALYZE_STEPS.length - 1, x + 1)), 2200);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="enter mx-auto w-full max-w-md rounded-card border border-rule bg-paper p-6 shadow-[var(--shadow)]" role="status" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className="relative inline-flex size-10 items-center justify-center rounded-full bg-lilac-soft text-lilac">
          <span className="orbit" />
          <Icon name="sparkles" size={18} />
        </span>
        <div>
          <p className="t-card">Building your report</p>
          <p className="t-meta">Usually 10 to 20 seconds</p>
        </div>
      </div>
      <ol className="mt-5 flex flex-col gap-2.5">
        {ANALYZE_STEPS.map((s, k) => (
          <li key={s} className={cx("flex items-center gap-3 text-[14px] transition-opacity duration-300", k > i && "opacity-40")}>
            <span className={cx("inline-flex size-5 shrink-0 items-center justify-center rounded-full", k < i ? "bg-mint-soft text-mint" : k === i ? "bg-lilac-soft text-lilac" : "bg-paper-3")}>
              {k < i ? <Icon name="check" size={11} /> : k === i ? <span className="pulse-dot size-1.5 rounded-full bg-current" /> : null}
            </span>
            {s}
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-col gap-2" aria-hidden>
        <span className="skeleton h-3 w-full" />
        <span className="skeleton h-3 w-4/5" />
      </div>
    </div>
  );
}
