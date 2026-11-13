"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { cx } from "@/components/ui";
import { saveResume } from "@/lib/resume-actions";

function Progress() {
  const { pending } = useFormStatus();
  if (!pending) return null;
  return (
    <p role="status" className="t-small enter flex items-center gap-2 text-ink-2">
      <span className="dots text-lilac"><span /><span /><span /></span>
      Reading it like a recruiter would. This takes about 20 seconds.
    </p>
  );
}

/** Upload a PDF (or text file), or paste the resume. */
export function ResumeForm({ replacing = false }: { replacing?: boolean }) {
  const [state, action] = useActionState(saveResume, undefined);
  const [paste, setPaste] = useState(false);
  const [name, setName] = useState<string | null>(null);

  return (
    <form action={action} className="flex flex-col gap-4">
      {paste ? (
        <label className="flex flex-col gap-2">
          <span className="t-label">Paste your resume</span>
          <textarea name="text" rows={10} maxLength={20000} required className="rounded-xl border border-rule bg-paper-2 px-4 py-3 t-body" placeholder="Copy everything from your resume and paste it here." />
        </label>
      ) : (
        <label
          className={cx(
            "press flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
            name ? "border-lilac bg-lilac-soft" : "border-rule bg-paper-2 hover:border-ink-3",
          )}
        >
          <span className="inline-flex size-11 items-center justify-center rounded-full bg-paper text-ink-2"><Icon name={name ? "file" : "upload"} size={20} /></span>
          <span className="t-label break-anywhere">{name ?? (replacing ? "Choose a new PDF" : "Choose your resume (PDF)")}</span>
          <span className="t-meta">PDF or text, up to 5 MB</span>
          <input type="file" name="file" accept="application/pdf,.pdf,text/plain,.txt,.md" required className="sr-only" onChange={(e) => setName(e.currentTarget.files?.[0]?.name ?? null)} />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText="Reviewing"><Icon name="file" size={16} />{replacing ? "Review the new version" : "Review my resume"}</SubmitButton>
        <button type="button" className="t-small link text-ink-2" onClick={() => setPaste((p) => !p)}>
          {paste ? "Upload a file instead" : "Paste the text instead"}
        </button>
      </div>
      <Progress />
      {state?.error ? <p role="alert" className="t-small text-bad">{state.error}</p> : null}
      <p className="t-meta">We keep the text and the review, never the file. Delete it any time.</p>
    </form>
  );
}
