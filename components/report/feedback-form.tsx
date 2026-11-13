"use client";

import { useActionState, useState } from "react";
import { Icon } from "@/components/icons";
import { cx } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { submitFeedback } from "@/lib/feedback";
import { BEST_OPTIONS } from "@/lib/feedback-options";

function Choice({ name, value, checked, onChange, children, className }: { name: string; value: string | number; checked: boolean; onChange: () => void; children: React.ReactNode; className?: string }) {
  return (
    <label
      className={cx(
        "press hit inline-flex min-h-9 cursor-pointer items-center justify-center rounded-full px-3 text-[13px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
        checked ? "bg-ink text-paper" : "bg-paper-2 text-ink-2 hover:text-ink",
        className,
      )}
    >
      <input type="radio" className="sr-only" name={name} value={value} checked={checked} onChange={onChange} />
      {children}
    </label>
  );
}

/** 30-second tester survey under the report. */
export function FeedbackForm({ sessionId }: { sessionId: string }) {
  const [state, action] = useActionState(submitFeedback, undefined);
  const [useful, setUseful] = useState<number | null>(null);
  const [gap, setGap] = useState<string | null>(null);
  const [rec, setRec] = useState<number | null>(null);
  const [best, setBest] = useState<string | null>(null);

  if (state?.ok)
    return (
      <div className="enter flex items-center gap-3 rounded-xl bg-mint-soft px-4 py-3 text-[14px]">
        <Icon name="check" size={16} className="text-mint" />
        Thanks! This goes straight to the team building it.
      </div>
    );

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="sessionId" value={sessionId} />
      <fieldset>
        <legend className="t-label">How useful was this report?</legend>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <Choice key={n} name="useful" value={n} checked={useful === n} onChange={() => setUseful(n)}>{n}</Choice>
          ))}
        </div>
        <div className="t-meta mt-1 flex justify-between"><span>Not useful</span><span>Very useful</span></div>
      </fieldset>

      <fieldset>
        <legend className="t-label">Did your #1 gap feel right?</legend>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {(["yes", "partly", "no"] as const).map((v) => (
            <Choice key={v} name="gapRight" value={v} checked={gap === v} onChange={() => setGap(v)}>{v === "yes" ? "Yes" : v === "partly" ? "Partly" : "No"}</Choice>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="t-label">How likely are you to recommend it to a friend?</legend>
        <div className="mt-2 grid grid-cols-11 gap-1">
          {Array.from({ length: 11 }, (_, n) => (
            <Choice key={n} name="recommend" value={n} checked={rec === n} onChange={() => setRec(n)} className="min-h-8 px-0 text-[12px]">{n}</Choice>
          ))}
        </div>
        <div className="t-meta mt-1 flex justify-between"><span>Not likely</span><span>Very likely</span></div>
      </fieldset>

      <fieldset>
        <legend className="t-label">What helped most? <span className="t-meta font-normal">(optional)</span></legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {BEST_OPTIONS.map((o) => (
            <Choice key={o.value} name="best" value={o.value} checked={best === o.value} onChange={() => setBest(o.value)}>{o.label}</Choice>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="t-label">Anything confusing, broken or missing? <span className="t-meta font-normal">(optional)</span></span>
        <textarea name="comment" rows={3} maxLength={2000} className="mt-2 block w-full rounded-xl border border-rule bg-paper-2 px-4 py-3 text-[14px] outline-none focus:border-accent" />
      </label>

      {state?.error ? <p role="alert" className="t-small text-bad">{state.error}</p> : null}
      <SubmitButton disabled={useful == null || gap == null || rec == null}>Send feedback</SubmitButton>
    </form>
  );
}
