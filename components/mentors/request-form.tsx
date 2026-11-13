"use client";

import { useActionState, useState, useTransition } from "react";
import { Button, TextArea } from "@/components/ui";
import { draftOutreach, reportUser, requestConnection } from "@/lib/mentors/actions";

export function RequestForm({ mentorId, mentorName, gap, gapName, disabled }: { mentorId: string; mentorName: string; gap?: string; gapName?: string; disabled?: string }) {
  const [state, action, pending] = useActionState(requestConnection, undefined);
  const [message, setMessage] = useState("");
  const [drafting, startDraft] = useTransition();

  if (state?.ok) return <p role="status" className="pop rounded-xl bg-good-soft p-4 t-body text-good">{state.ok}</p>;
  if (disabled) return <p className="t-body text-ink-2">{disabled}</p>;

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="mentorId" value={mentorId} />
      {gap ? <input type="hidden" name="gap" value={gap} /> : null}
      <TextArea
        label={`Message to ${mentorName}`}
        name="message"
        rows={6}
        maxLength={1200}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Say who you are, what you're working on, and what you'd like 15 minutes on."
      />
      {gap && gapName ? (
        <button
          type="button"
          className="self-start t-small link"
          disabled={drafting}
          onClick={() => startDraft(async () => setMessage((await draftOutreach(mentorId, gap)) || message))}
        >
          {drafting ? "Drafting…" : `✨ Draft it for me (about ${gapName})`}
        </button>
      ) : null}
      {state?.error ? <p role="alert" className="t-small text-bad">{state.error}</p> : null}
      <Button type="submit" disabled={pending || message.trim().length < 40}>Send request</Button>
      <p className="t-meta">Edit the draft so it sounds like you. Mentors can tell.</p>
    </form>
  );
}

export function ReportButton({ target }: { target: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(reportUser, undefined);
  if (state?.ok) return <p className="t-meta">{state.ok}</p>;
  if (!open) return <button className="t-meta underline underline-offset-4" onClick={() => setOpen(true)}>Report this profile</button>;
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="target" value={target} />
      <TextArea label="What happened?" name="reason" rows={3} maxLength={1000} required />
      {state?.error ? <p role="alert" className="t-small text-bad">{state.error}</p> : null}
      <Button variant="secondary" type="submit" disabled={pending}>Send report</Button>
    </form>
  );
}
