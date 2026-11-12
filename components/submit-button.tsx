"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";

/** Submit button that shows typing dots (and the optional `pendingText`) while its form's server action runs. */
export function SubmitButton({ children, pendingText, ...p }: ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || p.disabled} aria-busy={pending} {...p}>
      {pending ? (
        <>
          <span className="dots"><span /><span /><span /></span>
          {pendingText ? <span>{pendingText}</span> : null}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
