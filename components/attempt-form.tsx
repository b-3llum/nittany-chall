"use client";

import { useActionState } from "react";
import { Button, TextArea } from "@/components/ui";
import { submitAttempt } from "@/lib/interview/actions";

export function AttemptForm({ exerciseId, sessionId }: { exerciseId: string; sessionId?: string }) {
  const [state, action, pending] = useActionState(submitAttempt, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="exerciseId" value={exerciseId} />
      {sessionId ? <input type="hidden" name="sessionId" value={sessionId} /> : null}
      <TextArea label="Your answer" name="answer" rows={10} maxLength={6000} required placeholder="Write it like you'd explain it to your team lead." />
      {state?.error ? <p role="alert" className="t-small text-bad">{state.error}</p> : null}
      <Button type="submit" disabled={pending}>{pending ? "Grading…" : "Submit answer"}</Button>
    </form>
  );
}
