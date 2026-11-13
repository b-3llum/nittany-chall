"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { addJob } from "@/lib/job-actions";

function Progress() {
  const { pending } = useFormStatus();
  if (!pending) return null;
  return (
    <p role="status" className="t-small enter flex items-center gap-2 text-ink-2">
      <span className="dots text-sky"><span /><span /><span /></span>
      Reading the posting and picking what to practice. About 15 seconds.
    </p>
  );
}

const field = "w-full rounded-xl border border-rule bg-paper-2 px-4 py-3 t-body";

/** Paste a job posting to get a prep brief and a mock interview built from it. */
export function JobForm() {
  const [state, action] = useActionState(addJob, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="t-label">Job title <span className="t-meta">(optional)</span></span>
          <input name="title" maxLength={200} className={field} placeholder="SOC Analyst Intern" autoComplete="off" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="t-label">Company <span className="t-meta">(optional)</span></span>
          <input name="company" maxLength={200} className={field} placeholder="Penn State Health" autoComplete="organization" />
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="t-label">The job description</span>
        <textarea name="posting" rows={9} maxLength={20000} required className={field} placeholder="Paste the whole posting: responsibilities, requirements, about the team." />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="t-label">Link to the posting <span className="t-meta">(optional, helps the research)</span></span>
        <input name="url" type="url" inputMode="url" maxLength={500} className={field} placeholder="https://…" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText="Analyzing"><Icon name="briefcase" size={16} />Build my prep</SubmitButton>
      </div>
      <Progress />
      {state?.error ? <p role="alert" className="t-small text-bad">{state.error}</p> : null}
    </form>
  );
}
