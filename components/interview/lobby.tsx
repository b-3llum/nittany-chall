"use client";

import Link from "next/link";
import type { Track } from "@/lib/content/tracks";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Avatar, Button, Pill, cx } from "@/components/ui";
import { LENGTHS, LEVELS, STYLES, type Style } from "@/lib/content/interview-options";
import type { useRecorder } from "./use-recorder";
import { Waveform } from "./parts";

export type LobbySettings = { length: number; level: 1 | 2 | 3; focus: string | null; style: Style };

function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string; hint: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="t-label">{label}</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <label
              key={String(o.value)}
              className={cx(
                "press flex cursor-pointer flex-col rounded-xl border px-3.5 py-2.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
                on ? "border-ink bg-ink text-paper" : "border-rule bg-paper hover:bg-paper-2",
              )}
            >
              <input type="radio" className="sr-only" name={label} checked={on} onChange={() => onChange(o.value)} />
              <span className="text-[14px] font-medium">{o.label}</span>
              <span className={cx("text-[12px]", on ? "opacity-75" : "text-ink-3")}>{o.hint}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Pre-call screen: pick length, difficulty, focus and voice/typing, and check the mic. */
export function Lobby({
  interviewer,
  trackName,
  mini,
  resume,
  voiceAvailable,
  initial,
  gaps,
  job,
  rec,
  onStart,
}: {
  interviewer: Track["interviewer"];
  trackName: string;
  mini: boolean;
  resume: boolean;
  voiceAvailable: boolean;
  initial: LobbySettings;
  gaps: { key: string; name: string }[];
  /** a job interview: the posting decides the questions, so there is no skill picker */
  job?: { title: string; company: string } | null;
  rec: ReturnType<typeof useRecorder>;
  onStart: (c: LobbySettings & { voice: boolean }) => void;
}) {
  const [s, setS] = useState<LobbySettings>(initial);
  const [voice, setVoice] = useState(voiceAvailable);
  const [testing, setTesting] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!testing) return;
    let stop = () => {};
    let alive = true;
    void rec.monitor().then((fn) => (alive ? (stop = fn) : fn()));
    return () => {
      alive = false;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testing]);

  const configurable = !mini && !resume;
  const minutes = s.length === 2 ? 5 : s.length === 4 ? 12 : 20;

  return (
    <div className="frame-glow flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] md:px-8">
        <Link href={mini ? "/" : "/interviews"} className="t-meta inline-flex items-center gap-1 hover:text-ink"><Icon name="left" size={14} />Back</Link>
        <span className="t-meta">{job ? `Job prep · ${trackName}` : trackName}</span>
      </header>

      <main className="mx-auto grid w-full max-w-5xl flex-1 items-start gap-4 px-4 py-6 md:grid-cols-[1fr_1.25fr] md:px-8 md:py-10">
        <section className="enter rounded-card border border-rule bg-paper p-6 shadow-[var(--shadow)]">
          <div className="flex items-center gap-4">
            <Avatar name={interviewer.name} size={64} tone="lilac" />
            <div>
              <p className="t-section">{interviewer.full_name}</p>
              <p className="t-small text-ink-2">{interviewer.title} · <span className="t-num">{interviewer.years}</span> years</p>
              <p className="t-meta">{interviewer.company}</p>
            </div>
          </div>
          <p className="t-small mt-4 text-ink-2">{interviewer.background}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {interviewer.specialties.map((s) => <Pill key={s}>{s}</Pill>)}
          </div>
          <h1 className="t-title mt-6">{resume ? "Pick up where you left off" : mini ? "A quick chat and two questions" : job ? "Practice for this job" : "Your mock interview"}</h1>
          {job && !resume ? (
            <p className="mt-2 rounded-xl bg-lilac-soft px-4 py-3 text-[14px]">
              <span className="font-medium">{job.title}</span>
              {job.company ? <span className="text-ink-2"> at {job.company}</span> : null}
            </p>
          ) : null}
          <ul className="mt-5 flex flex-col gap-3 text-[14px]">
            {[
              ["messages", mini ? "It starts with a minute about you. Not scored." : "It starts with a minute about you and one question about your experience. Neither is scored."],
              ["trend", job ? "Technical questions come from the posting itself, then the skills it leans on. Stuck? You'll get a hint, not a dead end." : s.style === "internship" ? "Simple questions on the fundamentals, asked in plain English. Stuck? You'll get a hint, not a dead end." : "Technical questions start easy and adjust to how you're doing. Stuck? You'll get a hint, not a dead end."],
              ["mic", voiceAvailable ? "Answer out loud like a real phone screen, or type. Switch anytime." : "Type your answers like a written screen."],
              ...(s.style === "internship" && !job ? [] : [["monitor", "Some questions put a log, snippet or header on your screen to talk through."]]),
              ["target", "Afterwards: your #1 gap, model answers for each question and delivery tips."],
            ].map(([icon, text]) => (
              <li key={text} className="flex gap-3">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-paper-2 text-ink-2"><Icon name={icon as "mic"} size={15} /></span>
                <span className="pt-1.5 text-ink-2">{text}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="enter flex flex-col gap-6 rounded-card border border-rule bg-paper p-6 shadow-[var(--shadow)]" style={{ transitionDelay: "60ms" }}>
          {configurable ? (
            <>
              <Segmented label="Interviewing for" value={s.style} options={STYLES} onChange={(style) => setS({ ...s, style })} />
              <Segmented label="Length" value={s.length} options={LENGTHS} onChange={(length) => setS({ ...s, length })} />
              {s.style === "internship" ? (
                <p className="t-small -mt-2 rounded-xl bg-mint-soft px-4 py-3 text-ink-2">
                  Internship screens ask the basics interviewers check students on, like &ldquo;What is the OWASP Top 10?&rdquo;, in plain English. A clear, high-level answer in your own words is what counts.
                </p>
              ) : (
                <Segmented label="Difficulty" value={s.level} options={LEVELS} onChange={(level) => setS({ ...s, level })} />
              )}
              {job ? null : <div>
                <label htmlFor="focus" className="t-label">Start with</label>
                <select
                  id="focus"
                  value={s.focus ?? ""}
                  onChange={(e) => setS({ ...s, focus: e.target.value || null })}
                  className="mt-2 block min-h-11 w-full rounded-xl border border-rule bg-paper-2 px-3.5 text-[15px] outline-none focus:border-accent"
                >
                  <option value="">A mix of skills (recommended)</option>
                  {gaps.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
                </select>
              </div>}
            </>
          ) : (
            <div>
              <p className="t-label">{resume ? "Where you are" : "What happens"}</p>
              <ol className="mt-3 flex flex-col gap-2">
                {(resume
                  ? ["Your answers so far are saved", "Pick up at the current question", "Get your report when you finish"]
                  : ["A quick hello, then two questions from real interviews, about 5 minutes", "Your #1 skill gap, with the moment that decided it", "A hands-on exercise and mentors for that gap"]
                ).map((t, i) => (
                  <li key={t} className="flex items-center gap-3 rounded-xl bg-paper-2 px-3.5 py-3 text-[14px]">
                    <span className="t-num inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-lilac-soft text-[11px] font-semibold text-lilac">{i + 1}</span>
                    {t}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {voiceAvailable ? (
            <fieldset>
              <legend className="t-label">How you&apos;ll answer</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[
                  [true, "mic", "Out loud"],
                  [false, "keyboard", "Typing"],
                ].map(([v, icon, label]) => (
                  <label key={String(v)} className={cx("press flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-3 text-[14px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent", voice === v ? "border-ink bg-ink text-paper" : "border-rule hover:bg-paper-2")}>
                    <input type="radio" name="answer-mode" className="sr-only" checked={voice === v} onChange={() => setVoice(v as boolean)} />
                    <Icon name={icon as "mic"} size={16} />{label as string}
                  </label>
                ))}
              </div>
              {voice ? (
                <div className="mt-3 flex items-center gap-3 rounded-xl bg-paper-2 px-3.5 py-2.5">
                  {testing ? <Waveform level={rec.level} bars={22} className="h-8 flex-1" /> : <p className="t-small flex-1 text-ink-2">Quiet room, headphones if you have them.</p>}
                  <Button type="button" size="sm" variant="secondary" onClick={() => setTesting((t) => !t)}>{testing ? "Done" : "Test mic"}</Button>
                </div>
              ) : null}
              {rec.status === "denied" ? <p className="mt-2 t-small text-bad">Microphone blocked. Allow it in your browser settings, or choose Typing.</p> : null}
            </fieldset>
          ) : null}

          <div className="flex flex-col gap-2">
            <Button
              disabled={starting}
              onClick={() => {
                setStarting(true);
                setTesting(false);
                onStart({ ...s, voice: voiceAvailable && voice });
              }}
            >
              {starting ? <span className="dots"><span /><span /><span /></span> : resume ? "Resume interview" : "I'm ready"}
            </Button>
            {!resume ? <p className="t-meta text-center">{mini ? "About 5 minutes." : `About ${minutes} minutes.`} You can end early and still get a report.</p> : null}
          </div>
        </section>
      </main>
    </div>
  );
}
