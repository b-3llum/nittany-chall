"use client";

import { useActionState, useEffect, useRef } from "react";
import { Icon } from "@/components/icons";
import { sendMessage, type SendState } from "@/lib/messages-actions";

export function Composer({ requestId, placeholder }: { requestId: string; placeholder: string }) {
  const [state, action, pending] = useActionState<SendState, FormData>(sendMessage, undefined);
  const form = useRef<HTMLFormElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (state?.sent) {
      form.current?.reset();
      box.current?.focus();
    }
  }, [state?.sent]);

  // keep the newest message in view
  useEffect(() => {
    const list = form.current?.previousElementSibling;
    // eslint-disable-next-line react-hooks/immutability -- scrolling a DOM node, not React state
    if (list) list.scrollTop = list.scrollHeight;
  }, [state?.sent]);

  return (
    <form ref={form} action={action} className="pb-safe border-t border-rule px-4 pt-3 md:px-6">
      <input type="hidden" name="requestId" value={requestId} />
      <div className="flex items-end gap-2 rounded-2xl border border-rule bg-paper-2 p-1.5 pl-4 focus-within:border-accent">
        <label className="flex-1">
          <span className="sr-only">Message</span>
          <textarea
            ref={box}
            name="body"
            rows={1}
            required
            maxLength={2000}
            placeholder={placeholder}
            className="field-sizing-content max-h-40 min-h-9 w-full resize-none bg-transparent py-1.5 outline-none placeholder:text-ink-3"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                form.current?.requestSubmit();
              }
            }}
          />
        </label>
        <button type="submit" disabled={pending} aria-label="Send message" className="press hit inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-paper disabled:opacity-40">
          <Icon name="send" size={16} />
        </button>
      </div>
      {state?.error ? <p role="alert" className="t-small mt-1.5 text-bad">{state.error}</p> : <p className="t-meta mt-1.5 hidden sm:block">Enter to send · Shift+Enter for a new line</p>}
    </form>
  );
}
