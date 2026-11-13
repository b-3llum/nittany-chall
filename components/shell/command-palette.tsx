"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Icon, type IconName } from "@/components/icons";
import { cx } from "@/components/ui";
import type { NavGroup, QuickAction } from "./types";

type Entry = { key: string; label: string; hint?: string; icon: IconName; group: string; run: () => void };

/** Ctrl/⌘+K: jump to any page or start an action. Opened from the top bar too (custom event). */
export function CommandPalette({ groups, actions }: { groups: NavGroup[]; actions: QuickAction[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [pending, start] = useTransition();
  const [running, setRunning] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-command", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-command", onOpen);
    };
  }, []);

  // fresh search each time it opens (adjust state during render; focus is a DOM effect)
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQ("");
      setSel(0);
    }
  }
  useEffect(() => {
    if (open) requestAnimationFrame(() => input.current?.focus());
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const nav = groups.flatMap((g) =>
      g.items.map((i): Entry => ({ key: i.href, label: i.label, icon: i.icon, group: "Go to", run: () => router.push(i.href) })),
    );
    const acts = actions.map((a, n): Entry => ({
      key: `a${n}`,
      label: a.label,
      hint: a.hint,
      icon: a.icon,
      group: "Actions",
      run: () => {
        setRunning(a.pendingText ?? "Working on it");
        start(() => a.action());
      },
    }));
    const all = [...acts, ...nav];
    const needle = q.trim().toLowerCase();
    return needle ? all.filter((e) => `${e.label} ${e.hint ?? ""}`.toLowerCase().includes(needle)) : all;
  }, [groups, actions, q, router]);

  if (!open)
    return pending && running ? (
      <div role="status" className="enter fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-ink px-4 py-2.5 text-[13px] font-medium text-paper shadow-2xl max-md:bottom-24">
        <span className="dots"><span /><span /><span /></span>
        {running}…
      </div>
    ) : null;

  const choose = (e: Entry | undefined) => {
    if (!e) return;
    e.run();
    setOpen(false);
  };

  let lastGroup = "";
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal aria-label="Command menu">
      <button aria-label="Close" className="backdrop absolute inset-0 bg-ink/25" onClick={() => setOpen(false)} />
      <div className="popover relative w-full max-w-lg overflow-hidden rounded-2xl border border-rule bg-paper shadow-2xl">
        <div className="flex items-center gap-3 border-b border-rule px-4">
          <Icon name="search" className="text-ink-3" />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(entries.length - 1, s + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(0, s - 1));
              } else if (e.key === "Enter") choose(entries[sel]);
            }}
            placeholder="Search pages and actions…"
            aria-label="Search pages and actions"
            className="h-13 flex-1 bg-transparent py-3.5 outline-none placeholder:text-ink-3"
          />
          {pending ? <span className="t-meta">Starting…</span> : <kbd className="rounded-md border border-rule px-1.5 text-[11px] text-ink-2">Esc</kbd>}
        </div>
        <ul className="scroll-quiet max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {entries.length === 0 ? <li className="t-small px-3 py-6 text-center text-ink-2">No matches.</li> : null}
          {entries.map((e, n) => {
            const header = e.group !== lastGroup ? e.group : null;
            lastGroup = e.group;
            return (
              <li key={e.key} role="option" aria-selected={n === sel}>
                {header ? <p className="t-eyebrow px-3 pb-1 pt-2">{header}</p> : null}
                <button
                  type="button"
                  onMouseEnter={() => setSel(n)}
                  onClick={() => choose(e)}
                  className={cx("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px]", n === sel ? "bg-paper-2" : "")}
                >
                  <Icon name={e.icon} size={16} className="text-ink-2" />
                  <span className="flex-1">{e.label}</span>
                  {e.hint ? <span className="t-meta">{e.hint}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
