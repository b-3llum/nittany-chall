"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { Avatar } from "@/components/ui";
import type { LiveSnapshot } from "@/lib/messages";

type ThreadHandler = (t: NonNullable<LiveSnapshot["thread"]>) => void;
type Follow = { thread: string; after: number; onThread: ThreadHandler } | null;

const Ctx = createContext<{ unread: number | null; follow: (f: Follow) => void } | null>(null);

/** Live unread count for nav badges (null outside the provider, e.g. signed out). */
export const useLiveUnread = () => useContext(Ctx)?.unread ?? null;

/** An open conversation subscribes to its own updates; the provider reconnects the stream to include it. */
export function useFollowThread(thread: string, after: number, onThread: ThreadHandler) {
  const ctx = useContext(Ctx);
  const handler = useRef(onThread);
  useEffect(() => {
    handler.current = onThread;
  });
  useEffect(() => {
    ctx?.follow({ thread, after, onThread: (t) => handler.current(t) });
    return () => ctx?.follow(null);
    // `after` only matters for the first connection; later reconnects continue from the stream's own cursor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread]);
}

type Toast = { id: string; requestId: string; from: string; body: string };

/**
 * One Server-Sent Events stream per tab. Pushes the unread count, pops up new messages that arrive while you're
 * elsewhere in the app, shows a browser notification when the tab is in the background (if you allowed it), and
 * prefixes the tab title with the unread count.
 */
export function LiveMessages({ initialUnread, children }: { initialUnread: number; children: React.ReactNode }) {
  const [unread, setUnread] = useState(initialUnread);
  const [follow, setFollow] = useState<Follow>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const followRef = useRef<Follow>(null);
  const lastLatest = useRef<string | null | undefined>(undefined); // undefined = first snapshot not seen yet
  const pathname = usePathname();
  const router = useRouter();
  const lastUnread = useRef<number | null>(null);
  const openThread = pathname.startsWith("/messages/") ? pathname.split("/")[2] : null;
  const openRef = useRef(openThread);
  const listingRef = useRef(pathname.startsWith("/messages"));
  useEffect(() => {
    openRef.current = openThread;
    listingRef.current = pathname.startsWith("/messages");
  }, [openThread, pathname]);
  useEffect(() => {
    followRef.current = follow;
  }, [follow]);

  useEffect(() => {
    const qs = follow ? `?thread=${encodeURIComponent(follow.thread)}&after=${follow.after}` : "";
    const es = new EventSource(`/api/messages/stream${qs}`);
    es.onmessage = (ev) => {
      let snap: LiveSnapshot;
      try {
        snap = JSON.parse(ev.data) as LiveSnapshot;
      } catch {
        return;
      }
      setUnread(snap.unread);
      if (snap.thread && followRef.current?.thread === snap.thread.id) followRef.current.onThread(snap.thread);

      const l = snap.latest;
      const fresh = lastLatest.current !== undefined && l && l.id !== lastLatest.current;
      const unreadChanged = lastUnread.current !== null && lastUnread.current !== snap.unread;
      lastLatest.current = l?.id ?? null;
      lastUnread.current = snap.unread;
      // keep the conversation list (order, previews, unread dots) current while it's on screen
      if ((fresh || unreadChanged) && listingRef.current) router.refresh();
      if (!fresh || !l) return;
      const watching = openRef.current === l.requestId && document.visibilityState === "visible";
      if (watching) return;
      setToast({ id: l.id, requestId: l.requestId, from: l.from, body: l.body });
      if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
        try {
          const n = new Notification(`${l.from} sent you a message`, { body: l.body, tag: l.requestId });
          n.onclick = () => {
            window.focus();
            router.push(`/messages/${l.requestId}`);
            n.close();
          };
        } catch {
          /* some mobile browsers only allow notifications from a service worker */
        }
      }
    };
    return () => es.close();
  }, [follow, router]);

  // "(2) Messages · Gapcheck": unread count in the tab title
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\)\s/, "");
    document.title = unread ? `(${unread > 99 ? "99+" : unread}) ${base}` : base;
  }, [unread, pathname]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(t);
  }, [toast]);

  const followCb = useCallback((f: Follow) => setFollow(f), []);

  return (
    <Ctx.Provider value={{ unread, follow: followCb }}>
      {children}
      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-6 md:justify-end md:px-6" role="status" aria-live="polite">
          <div key={toast.id} className="enter pointer-events-auto flex w-full max-w-sm items-start gap-1 rounded-2xl border border-rule bg-paper p-1.5 shadow-2xl">
            <button
              onClick={() => {
                setToast(null);
                router.push(`/messages/${toast.requestId}`);
              }}
              className="flex min-w-0 flex-1 items-start gap-3 rounded-xl p-2 text-left hover:bg-paper-2"
            >
              <Avatar name={toast.from} size={36} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[13px] font-medium"><Icon name="messages" size={13} className="text-accent" />{toast.from}</span>
                <span className="mt-0.5 line-clamp-2 block text-[13px] text-ink-2">{toast.body}</span>
              </span>
            </button>
            <button aria-label="Dismiss" onClick={() => setToast(null)} className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-paper-2">
              <Icon name="x" size={14} />
            </button>
          </div>
        </div>
      ) : null}
    </Ctx.Provider>
  );
}

/** Asks for browser notification permission (only from a click, as browsers require). */
export function NotificationToggle() {
  const [perm, setPerm] = useState<NotificationPermission | "unsupported" | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- permission is only readable in the browser
    setPerm("Notification" in window ? Notification.permission : "unsupported");
  }, []);
  if (perm === null || perm === "unsupported" || perm === "granted") return null;
  if (perm === "denied") return <p className="t-meta">Browser notifications are blocked for this site. You can allow them in your browser settings.</p>;
  return (
    <button
      onClick={async () => setPerm(await Notification.requestPermission())}
      className="press hit inline-flex min-h-9 items-center gap-2 rounded-full bg-accent-soft px-3.5 text-[13px] font-medium text-accent"
    >
      <Icon name="messages" size={14} />Get notified of new messages
    </button>
  );
}
