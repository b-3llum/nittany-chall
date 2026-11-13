"use client";

import { useActionState, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { LocalTime } from "@/components/local-time";
import { cx } from "@/components/ui";
import { sendMessage, type SendState } from "@/lib/messages-actions";
import { useFollowThread } from "./live";

export type ThreadMsg = { id: string; senderId: string; body: string; at: string; read?: boolean; pending?: boolean };

const signal = (id: string, action: "read" | "typing" | "stopped") =>
  fetch(`/api/messages/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }), keepalive: true }).catch(() => {});

/**
 * A conversation that updates live: new messages slide in, your own appear the moment you send, "Seen" shows
 * when the other person has read your latest message, and "typing…" while they write.
 */
export function ThreadView({
  requestId,
  me,
  otherName,
  intro,
  footerNote,
  initial,
  canSend,
}: {
  requestId: string;
  me: string;
  otherName: string;
  intro: React.ReactNode;
  footerNote?: React.ReactNode;
  initial: ThreadMsg[];
  canSend: boolean;
}) {
  const [live, setLive] = useState<ThreadMsg[]>([]);
  const [optimistic, setOptimistic] = useState<ThreadMsg[]>([]);
  const [seenId, setSeenId] = useState<string | null>(() => [...initial].reverse().find((m) => m.senderId === me && m.read)?.id ?? null);
  const [typing, setTyping] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const first = otherName.split(" ")[0];

  const after = useMemo(() => Math.max(0, ...initial.map((m) => new Date(m.at).getTime())), [initial]);
  useFollowThread(requestId, after, (t) => {
    if (t.messages.length) {
      setLive((cur) => [...cur, ...t.messages.filter((m) => !cur.some((c) => c.id === m.id))]);
      if (t.messages.some((m) => m.senderId !== me) && document.visibilityState === "visible") void signal(requestId, "read");
    }
    setSeenId(t.seenId);
    setTyping(t.typing);
  });

  // server-rendered + live + not-yet-confirmed sends, without duplicates
  const msgs = useMemo(() => {
    const byId = new Map<string, ThreadMsg>();
    for (const m of [...initial, ...live]) byId.set(m.id, m);
    const real = [...byId.values()].sort((a, b) => a.at.localeCompare(b.at));
    const mineBodies = real.filter((m) => m.senderId === me).map((m) => m.body);
    const pending = optimistic.filter((o) => {
      const i = mineBodies.indexOf(o.body);
      if (i === -1) return true;
      mineBodies.splice(i, 1); // confirmed: drop the placeholder
      return false;
    });
    return [...real, ...pending];
  }, [initial, live, optimistic, me]);

  // mark read on open and whenever the tab comes back into view
  useEffect(() => {
    const onVis = () => document.visibilityState === "visible" && void signal(requestId, "read");
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [requestId]);

  // stick to the newest message
  useLayoutEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length, typing]);

  const lastMine = [...msgs].reverse().find((m) => m.senderId === me && !m.id.startsWith("opener-"));
  const seenIdx = seenId ? msgs.findIndex((m) => m.id === seenId) : -1;
  const lastMineIdx = lastMine ? msgs.indexOf(lastMine) : -1;
  const receipt = !lastMine ? null : lastMine.pending ? "Sending…" : seenIdx >= lastMineIdx ? "Seen" : "Sent";

  return (
    <>
      <ol ref={list} className="scroll-quiet flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-5 md:px-6" aria-label="Messages" aria-live="polite">
        <li className="t-meta mx-auto rounded-full bg-paper-2 px-3 py-1">{intro}</li>
        {msgs.map((m) => {
          const mine = m.senderId === me;
          return (
            <li key={m.id} className={cx("enter-soft flex max-w-[80%] flex-col gap-1", mine ? "items-end self-end" : "items-start self-start")}>
              <div className={cx("whitespace-pre-line break-words rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed transition-opacity", mine ? "rounded-br-md bg-ink text-paper" : "rounded-bl-md bg-paper-2", m.pending && "opacity-60")}>
                {m.body}
              </div>
              <span className="t-meta px-1">
                {mine ? "You" : otherName} · <LocalTime iso={m.at} format="date-time" />
                {m === lastMine && receipt ? (
                  <span className={cx("ml-1.5 inline-flex items-center gap-0.5", receipt === "Seen" && "text-accent")}>
                    {receipt === "Seen" ? <Icon name="check" size={11} /> : null}
                    {receipt}
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
        {typing ? (
          <li className="enter-soft flex items-center gap-2 self-start rounded-2xl rounded-bl-md bg-paper-2 px-4 py-3 text-ink-2" aria-label={`${first} is typing`}>
            <span className="dots"><span /><span /><span /></span>
          </li>
        ) : null}
        {footerNote ? <li className="t-small mx-auto mt-2 text-center text-ink-2">{footerNote}</li> : null}
      </ol>
      {canSend ? (
        <Composer
          requestId={requestId}
          placeholder={`Message ${first}…`}
          onSend={(body) => setOptimistic((o) => [...o, { id: `tmp-${Date.now()}`, senderId: me, body, at: new Date().toISOString(), pending: true }])}
          onFailed={() => setOptimistic([])}
        />
      ) : null}
    </>
  );
}

function Composer({ requestId, placeholder, onSend, onFailed }: { requestId: string; placeholder: string; onSend: (body: string) => void; onFailed: () => void }) {
  const [state, action] = useActionState<SendState, FormData>(sendMessage, undefined);
  const form = useRef<HTMLFormElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const lastTyping = useRef(0);
  const lastBody = useRef("");

  useEffect(() => {
    if (!state?.error) return;
    onFailed();
    // roll back fully: the unsent text goes back in the box
    if (box.current && !box.current.value) box.current.value = lastBody.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form
      ref={form}
      action={action}
      onSubmit={() => {
        const body = box.current?.value.trim();
        if (!body) return;
        lastBody.current = body;
        onSend(body);
        void signal(requestId, "stopped");
        lastTyping.current = 0;
        // clear right away; the server action already has the form data
        requestAnimationFrame(() => {
          if (box.current) box.current.value = "";
          box.current?.focus();
        });
      }}
      className="pb-safe border-t border-rule px-4 pt-3 md:px-6"
    >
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
            onInput={() => {
              // tell the other side we're typing, at most every 2 s
              if (Date.now() - lastTyping.current > 2000) {
                lastTyping.current = Date.now();
                void signal(requestId, "typing");
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                form.current?.requestSubmit();
              }
            }}
          />
        </label>
        <button type="submit" aria-label="Send message" className="press hit inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-paper">
          <Icon name="send" size={16} />
        </button>
      </div>
      {state?.error ? <p role="alert" className="t-small mt-1.5 text-bad">{state.error}</p> : <p className="t-meta mt-1.5 hidden sm:block">Enter to send · Shift+Enter for a new line</p>}
    </form>
  );
}
