"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Ring } from "@/components/charts";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { Button, cx, Pill, toneSoft } from "@/components/ui";
import type { PlanKind } from "@/lib/db/schema";
import { addPlanItem, deletePlanItem, movePlanItem, planMyWeek, startPlanItem, togglePlanItem } from "@/lib/planner-actions";
import { KIND_ICON, KIND_NAME, KIND_TONE } from "./kinds";

export type PlanItemDTO = { id: string; kind: PlanKind; title: string; trackId: string | null; gapKey: string | null; startsAt: string; durationMin: number; done: boolean };
type TrackOpt = { id: string; name: string; gaps: { key: string; name: string }[] };

const H = 60; // px per hour
const FROM = 7; // first hour shown
const TO = 23; // last hour (exclusive)
const SNAP = 15;
const KINDS: PlanKind[] = ["interview", "drill", "exercise", "study", "mentor"];

const startOfWeek = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fmtTime = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function Planner({ items: initial, week, tracks, defaultTrack, defaultGap, pledge }: { items: PlanItemDTO[]; week: string | null; tracks: TrackOpt[]; defaultTrack: string; defaultGap?: string; pledge: number | null }) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<PlanKind | "all">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<Date | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [now, setNow] = useState(() => new Date());
  const [mobileDay, setMobileDay] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  /* Remove with undo: the block disappears now; the delete is only sent once the undo window closes. */
  const [removed, setRemoved] = useState<PlanItemDTO | null>(null);
  const pendingDelete = useRef<{ item: PlanItemDTO; timer: ReturnType<typeof setTimeout> } | null>(null);
  const commitDelete = useCallback((item: PlanItemDTO) => {
    pendingDelete.current = null;
    setRemoved((r) => (r?.id === item.id ? null : r));
    deletePlanItem(item.id).catch(() => {
      setItems((xs) => (xs.some((x) => x.id === item.id) ? xs : [...xs, item])); // rollback
      setMsg("Couldn't remove that block. It's back in your plan.");
    });
  }, []);
  const removeWithUndo = useCallback(
    (item: PlanItemDTO) => {
      if (pendingDelete.current) {
        clearTimeout(pendingDelete.current.timer);
        commitDelete(pendingDelete.current.item); // one undo at a time: the previous removal goes through
      }
      setItems((xs) => xs.filter((x) => x.id !== item.id));
      setRemoved(item);
      pendingDelete.current = { item, timer: setTimeout(() => commitDelete(item), 5000) };
    },
    [commitDelete],
  );
  const undoRemove = () => {
    const p = pendingDelete.current;
    if (!p) return;
    clearTimeout(p.timer);
    pendingDelete.current = null;
    setItems((xs) => [...xs, p.item]);
    setRemoved(null);
  };
  // leaving the page doesn't cancel a removal the person already confirmed by letting the toast expire
  useEffect(() => () => {
    const p = pendingDelete.current;
    if (p) {
      clearTimeout(p.timer);
      void deletePlanItem(p.item.id);
    }
  }, []);

  // take fresh server data after router.refresh() (adjust state during render, not in an effect)
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setItems(initial);
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only: the grid needs the viewer's clock after hydration
    setMounted(true);
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  const weekStart = useMemo(() => startOfWeek(week ? new Date(`${week}T12:00:00`) : new Date()), [week]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const weekEnd = addDays(weekStart, 7);
  const inWeek = items.filter((i) => {
    const d = new Date(i.startsAt);
    return d >= weekStart && d < weekEnd;
  });
  const visible = inWeek.filter((i) => filter === "all" || i.kind === filter);
  const done = inWeek.filter((i) => i.done).length;

  useEffect(() => {
    if (!mounted || !scroller.current) return;
    const todayIdx = days.findIndex((d) => sameDay(d, new Date()));
    setMobileDay(todayIdx >= 0 ? todayIdx : 0);
    const first = inWeek.map((i) => new Date(i.startsAt).getHours()).sort((a, b) => a - b)[0];
    const hour = Math.max(FROM, Math.min(TO - 6, (first ?? Math.max(9, new Date().getHours() - 1)) - 1));
    scroller.current.scrollTop = (hour - FROM) * H;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, weekStart]);

  const label = `${weekStart.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${addDays(weekStart, 6).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
  const isThisWeek = sameDay(startOfWeek(new Date()), weekStart);

  const move = (id: string, startsAt: Date, durationMin?: number) => {
    const before = items.find((x) => x.id === id);
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, startsAt: startsAt.toISOString(), durationMin: durationMin ?? x.durationMin } : x)));
    start(async () => {
      await movePlanItem(id, startsAt.toISOString(), durationMin).catch(() => {
        if (before) setItems((xs) => xs.map((x) => (x.id === id ? before : x))); // rollback to where it was
        setMsg("Couldn't move that block. It's back where it was.");
      });
    });
  };

  const openItem = items.find((i) => i.id === open) ?? null;

  if (!mounted) return <div className="h-[70vh] animate-pulse rounded-card bg-paper-2" aria-busy />;

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="t-title mr-2">{label}</h1>
        <div className="flex flex-wrap gap-1.5">
          {(["all", ...KINDS] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              aria-pressed={filter === k}
              className={cx("press hit inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium", filter === k ? "bg-ink text-paper" : "bg-paper-2 text-ink-2 hover:text-ink")}
            >
              {k === "all" ? <><Icon name="check" size={14} />All</> : KIND_NAME[k]}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <Link href={`/planner?week=${ymd(addDays(weekStart, -7))}`} className="press hit inline-flex size-9 items-center justify-center rounded-full border border-rule hover:bg-paper-2" aria-label="Previous week"><Icon name="left" size={16} /></Link>
          <Link href="/planner" className={cx("press hit inline-flex h-9 items-center rounded-full border border-rule px-3 text-[13px] font-medium hover:bg-paper-2", isThisWeek && "pointer-events-none opacity-50")}>This week</Link>
          <Link href={`/planner?week=${ymd(addDays(weekStart, 7))}`} className="press hit inline-flex size-9 items-center justify-center rounded-full border border-rule hover:bg-paper-2" aria-label="Next week"><Icon name="right" size={16} /></Link>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_280px]">
        {/* Calendar (desktop) */}
        <div className="hidden overflow-hidden rounded-card border border-rule bg-paper md:block">
          <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-rule">
            <div />
            {days.map((d, i) => {
              const today = sameDay(d, now);
              return (
                <div key={i} className="flex justify-center px-1 py-2">
                  <span className={cx("rounded-md px-2 py-1 text-[12px] t-num", today ? "bg-ink font-medium text-paper" : "text-ink-2")}>
                    {d.getDate()} - {d.toLocaleDateString(undefined, { weekday: "short" })}
                  </span>
                </div>
              );
            })}
          </div>
          <div ref={scroller} className="scroll-quiet relative max-h-[calc(100dvh-280px)] min-h-[420px] overflow-y-auto">
            <div className="relative grid grid-cols-[56px_repeat(7,minmax(0,1fr))]" style={{ height: (TO - FROM) * H }}>
              <div className="relative">
                {Array.from({ length: TO - FROM }, (_, h) => (
                  <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-ink-3 t-num" style={{ top: h * H }}>
                    {h === 0 ? "" : `${String(FROM + h).padStart(2, "0")}:00`}
                  </span>
                ))}
              </div>
              {days.map((d, di) => (
                <DayColumn
                  key={di}
                  day={d}
                  dayIndex={di}
                  items={visible.filter((i) => sameDay(new Date(i.startsAt), d))}
                  now={now}
                  onMove={move}
                  onOpen={setOpen}
                  onAdd={setAdding}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Agenda (phones) */}
        <div className="md:hidden">
          <div className="scroll-quiet -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-2">
            {days.map((d, i) => {
              const n = visible.filter((x) => sameDay(new Date(x.startsAt), d)).length;
              return (
                <button key={i} type="button" onClick={() => setMobileDay(i)} className={cx("press flex min-w-12 flex-col items-center rounded-2xl px-2 py-2", mobileDay === i ? "bg-ink text-paper" : "bg-paper-2")}>
                  <span className="text-[11px] opacity-70">{d.toLocaleDateString(undefined, { weekday: "short" })}</span>
                  <span className="text-[16px] font-semibold t-num">{d.getDate()}</span>
                  <span className={cx("mt-0.5 size-1.5 rounded-full", n ? (mobileDay === i ? "bg-paper" : "bg-ink") : "bg-transparent")} />
                </button>
              );
            })}
          </div>
          <ul className="mt-2 flex flex-col gap-2">
            {visible
              .filter((x) => sameDay(new Date(x.startsAt), days[mobileDay]))
              .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
              .map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => setOpen(x.id)} className={cx("press flex w-full items-center gap-3 rounded-2xl p-3 text-left", toneSoft[KIND_TONE[x.kind]], x.done && "opacity-60")}>
                    <Icon name={KIND_ICON[x.kind]} size={18} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{x.title}</span>
                      <span className="text-[12px] opacity-80">{fmtTime(new Date(x.startsAt))} · {x.durationMin} min</span>
                    </span>
                    {x.done ? <Icon name="check" size={18} /> : null}
                  </button>
                </li>
              ))}
            <li>
              <button type="button" onClick={() => setAdding(new Date(days[mobileDay].getTime() + 19 * 3600000))} className="press flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-rule text-[14px] text-ink-2">
                <Icon name="plus" size={16} />Add a block
              </button>
            </li>
          </ul>
        </div>

        {/* Week summary */}
        <aside className="flex flex-col gap-3">
          <div className="rounded-card border border-rule bg-paper p-4">
            <div className="flex items-center gap-4">
              <Ring value={done} max={Math.max(1, inWeek.length)} size={72} stroke={8} tone="mint" label="Week progress">
                <span className="text-[14px] font-semibold t-num">{done}/{inWeek.length}</span>
              </Ring>
              <div>
                <p className="t-eyebrow">This week</p>
                <p className="text-[16px] font-semibold t-num">{inWeek.length ? `${done} of ${inWeek.length} done` : "Nothing planned"}</p>
                <p className="t-meta">{pledge ? `Your goal: ${pledge} ${pledge === 1 ? "session" : "sessions"} a week` : "Set a weekly goal in onboarding"}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              {inWeek.length === 0 ? (
                <Button
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await planMyWeek(weekStart.toISOString());
                      if (r && "error" in r && r.error) setMsg(r.error);
                      router.refresh();
                    })
                  }
                >
                  <Icon name="planner" size={16} />
                  {pending ? "Planning…" : "Plan my week"}
                </Button>
              ) : null}
              <Button variant="secondary" onClick={() => setAdding(new Date(days[isThisWeek ? Math.min(6, (new Date().getDay() + 6) % 7) : 0].getTime() + 19 * 3600000))}>
                <Icon name="plus" size={16} />Add a block
              </Button>
              {msg ? <p role="status" className="t-small text-ink-2">{msg}</p> : null}
            </div>
          </div>
          <div className="rounded-card border border-rule bg-paper p-4">
            <p className="t-label">Legend</p>
            <ul className="mt-3 flex flex-col gap-2">
              {KINDS.map((k) => (
                <li key={k} className="flex items-center gap-2.5 text-[13px]">
                  <span className={cx("inline-flex size-7 items-center justify-center rounded-lg", toneSoft[KIND_TONE[k]])}><Icon name={KIND_ICON[k]} size={14} /></span>
                  <span className="flex-1">{KIND_NAME[k]}</span>
                  <span className="t-meta t-num">{inWeek.filter((i) => i.kind === k).length}</span>
                </li>
              ))}
            </ul>
            <p className="t-meta mt-3">Drag a block to move it, drag its bottom edge to resize. Finishing the activity ticks it off for you.</p>
          </div>
        </aside>
      </div>

      {openItem ? <ItemSheet item={openItem} onClose={() => setOpen(null)} onChange={setItems} onRemove={removeWithUndo} /> : null}
      {removed ? (
        <div role="status" className="enter fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ink py-2 pl-4 pr-2 text-[14px] text-paper shadow-2xl max-md:bottom-24">
          Removed from your plan
          <button type="button" onClick={undoRemove} className="press hit rounded-full bg-paper/15 px-3 py-1.5 text-[13px] font-medium hover:bg-paper/25">Undo</button>
        </div>
      ) : null}
      {adding ? <AddSheet at={adding} tracks={tracks} defaultTrack={defaultTrack} defaultGap={defaultGap} onClose={() => setAdding(null)} /> : null}
    </div>
  );
}

function DayColumn({
  day,
  dayIndex,
  items,
  now,
  onMove,
  onOpen,
  onAdd,
}: {
  day: Date;
  dayIndex: number;
  items: PlanItemDTO[];
  now: Date;
  onMove: (id: string, startsAt: Date, durationMin?: number) => void;
  onOpen: (id: string) => void;
  onAdd: (at: Date) => void;
}) {
  const col = useRef<HTMLDivElement>(null);
  const today = sameDay(day, now);
  const nowTop = ((now.getHours() - FROM) * 60 + now.getMinutes()) * (H / 60);

  return (
    <div
      ref={col}
      data-day={dayIndex}
      className={cx("relative border-l border-rule", today && "bg-paper-2/50")}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const y = e.nativeEvent.offsetY;
        const mins = Math.floor((y / H) * 2) * 30;
        onAdd(new Date(day.getTime() + (FROM * 60 + mins) * 60000));
      }}
    >
      {Array.from({ length: TO - FROM }, (_, h) => (
        <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-rule/70" style={{ top: h * H }} />
      ))}
      {items.map((i) => (
        <Block key={i.id} item={i} day={day} onMove={onMove} onOpen={onOpen} />
      ))}
      {today && nowTop > 0 && nowTop < (TO - FROM) * H ? (
        <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: nowTop }}>
          <span className="-ml-2 rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-medium text-paper t-num">{now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span>
          <span className="h-[2px] flex-1 bg-ink" />
        </div>
      ) : null}
    </div>
  );
}

function Block({ item, day, onMove, onOpen }: { item: PlanItemDTO; day: Date; onMove: (id: string, startsAt: Date, durationMin?: number) => void; onOpen: (id: string) => void }) {
  const s = new Date(item.startsAt);
  const top = ((s.getHours() - FROM) * 60 + s.getMinutes()) * (H / 60);
  const height = Math.max(24, item.durationMin * (H / 60) - 3);
  const [drag, setDrag] = useState<{ dx: number; dy: number; dh: number } | null>(null);
  const origin = useRef<{ x: number; y: number; mode: "move" | "resize"; colW: number; moved: boolean } | null>(null);
  const tone = KIND_TONE[item.kind];
  const end = new Date(s.getTime() + item.durationMin * 60000);

  const onDown = (e: React.PointerEvent, mode: "move" | "resize") => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const colW = (e.currentTarget.closest("[data-day]") as HTMLElement | null)?.offsetWidth ?? 100;
    origin.current = { x: e.clientX, y: e.clientY, mode, colW, moved: false };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMoveP = (e: React.PointerEvent) => {
    const o = origin.current;
    if (!o) return;
    const dx = e.clientX - o.x, dy = e.clientY - o.y;
    if (!o.moved && Math.hypot(dx, dy) < 4) return;
    o.moved = true;
    const snapPx = (SNAP / 60) * H;
    if (o.mode === "move") setDrag({ dx: Math.round(dx / o.colW) * o.colW, dy: Math.round(dy / snapPx) * snapPx, dh: 0 });
    else setDrag({ dx: 0, dy: 0, dh: Math.round(dy / snapPx) * snapPx });
  };
  const onUp = (e: React.PointerEvent) => {
    const o = origin.current;
    origin.current = null;
    if (!o) return;
    if (!o.moved) {
      if (o.mode === "move") onOpen(item.id);
      return;
    }
    const d = drag;
    setDrag(null);
    if (!d) return;
    e.stopPropagation();
    if (o.mode === "move") {
      const dayShift = Math.round(d.dx / o.colW);
      const minShift = Math.round((d.dy / H) * 60);
      const next = new Date(s.getTime() + minShift * 60000);
      next.setDate(next.getDate() + dayShift);
      const minOfDay = next.getHours() * 60 + next.getMinutes();
      if (minOfDay < FROM * 60 || minOfDay + item.durationMin > TO * 60 || dayShift + ((day.getDay() + 6) % 7) < 0 || dayShift + ((day.getDay() + 6) % 7) > 6) return;
      onMove(item.id, next);
    } else {
      const dur = Math.max(15, Math.min(240, item.durationMin + Math.round((d.dh / H) * 60)));
      if (dur !== item.durationMin) onMove(item.id, s, dur);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${item.title}, ${fmtTime(s)} to ${fmtTime(end)}${item.done ? ", done" : ""}`}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onOpen(item.id)}
      onPointerDown={(e) => onDown(e, "move")}
      onPointerMove={onMoveP}
      onPointerUp={onUp}
      onPointerCancel={() => {
        origin.current = null;
        setDrag(null);
      }}
      className={cx(
        "group absolute inset-x-1 z-[5] cursor-grab touch-none select-none overflow-hidden rounded-[10px] px-2 py-1.5 text-left",
        toneSoft[tone],
        item.done && "opacity-60",
        drag ? "z-20 cursor-grabbing shadow-lg ring-2 ring-ink/20" : "transition-shadow hover:shadow-md",
      )}
      style={{ top: top + 1, height: height + (drag?.dh ?? 0), transform: drag ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined }}
    >
      <div className="flex items-start justify-between gap-1">
        <p className="truncate text-[12px] font-semibold leading-tight">{item.title}</p>
        <span key={item.done ? "d" : "o"} className="swap mt-px shrink-0 opacity-80"><Icon name={item.done ? "check" : KIND_ICON[item.kind]} size={13} /></span>
      </div>
      {height > 34 ? <p className="mt-0.5 truncate text-[11px] opacity-80 t-num">{fmtTime(s)} - {fmtTime(end)}</p> : null}
      {item.done && height > 56 ? <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-paper px-2 py-0.5 text-[10px] font-medium text-ink"><Icon name="check" size={10} />Done</span> : null}
      <span
        aria-hidden
        onPointerDown={(e) => onDown(e, "resize")}
        className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 group-hover:opacity-100"
      >
        <span className="mx-auto mt-0.5 block h-1 w-6 rounded-full bg-current opacity-40" />
      </span>
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal aria-label={title}>
      <button aria-label="Close" className="backdrop absolute inset-0 bg-ink/30" onClick={onClose} />
      <div className="sheet pb-safe relative w-full max-w-md rounded-t-3xl bg-paper p-5 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <h2 className="t-section">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="press hit -mr-1 -mt-1 inline-flex size-9 items-center justify-center rounded-full hover:bg-paper-2"><Icon name="x" size={16} /></button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function ItemSheet({ item, onClose, onChange, onRemove }: { item: PlanItemDTO; onClose: () => void; onChange: React.Dispatch<React.SetStateAction<PlanItemDTO[]>>; onRemove: (item: PlanItemDTO) => void }) {
  const [pending, start] = useTransition();
  const s = new Date(item.startsAt);
  return (
    <Sheet title={item.title} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={KIND_TONE[item.kind]}><Icon name={KIND_ICON[item.kind]} size={12} />{KIND_NAME[item.kind]}</Pill>
        <span className="t-small text-ink-2">{s.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })} · {fmtTime(s)} · {item.durationMin} min</span>
        {item.done ? <Pill tone="mint"><Icon name="check" size={12} />Done</Pill> : null}
      </div>
      <div className="mt-5 flex flex-col gap-2">
        {!item.done ? (
          <form action={startPlanItem.bind(null, item.id)}>
            <SubmitButton className="w-full"><Icon name="play" size={15} />{item.kind === "study" ? "Open the skill" : item.kind === "mentor" ? "Open messages" : "Start now"}</SubmitButton>
          </form>
        ) : null}
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const flip = (xs: PlanItemDTO[]) => xs.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x));
              onChange(flip);
              onClose();
              await togglePlanItem(item.id).catch(() => onChange(flip)); // rollback
            })
          }
        >
          <Icon name="check" size={15} />
          {item.done ? "Mark as not done" : "Mark as done"}
        </Button>
        <Button
          variant="ghost"
          disabled={pending}
          className="text-bad hover:text-bad"
          onClick={() => {
            onRemove(item);
            onClose();
          }}
        >
          <Icon name="trash" size={15} />Remove from plan
        </Button>
      </div>
    </Sheet>
  );
}

function AddSheet({ at, tracks, defaultTrack, defaultGap, onClose }: { at: Date; tracks: TrackOpt[]; defaultTrack: string; defaultGap?: string; onClose: () => void }) {
  const router = useRouter();
  const [kind, setKind] = useState<PlanKind>("drill");
  const [trackId, setTrackId] = useState(defaultTrack);
  const t = tracks.find((x) => x.id === trackId) ?? tracks[0];
  const [gap, setGap] = useState(defaultGap && t.gaps.some((g) => g.key === defaultGap) ? defaultGap : t.gaps[0].key);
  const [date, setDate] = useState(ymd(at));
  const [time, setTime] = useState(`${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`);
  const [dur, setDur] = useState(30);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const gapName = t.gaps.find((g) => g.key === gap)?.name ?? "";
  const needsGap = kind === "drill" || kind === "exercise" || kind === "study";
  const title = kind === "interview" ? "Full mock interview" : kind === "mentor" ? "Mentor chat" : `${KIND_NAME[kind]}: ${gapName}`;

  return (
    <Sheet title="Add a block" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const startsAt = new Date(`${date}T${time}:00`);
          start(async () => {
            const r = await addPlanItem({ kind, title, startsAt: startsAt.toISOString(), durationMin: dur, trackId, gapKey: needsGap ? gap : undefined });
            if (r && "error" in r) return setErr(r.error ?? "Couldn't add it.");
            router.refresh();
            onClose();
          });
        }}
      >
        <fieldset>
          <legend className="t-label">What</legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {KINDS.map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} className={cx("press hit inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium", kind === k ? toneSoft[KIND_TONE[k]] + " ring-2 ring-current" : "bg-paper-2 text-ink-2")}>
                <Icon name={KIND_ICON[k]} size={14} />{KIND_NAME[k]}
              </button>
            ))}
          </div>
        </fieldset>
        {tracks.length > 1 ? (
          <label className="block">
            <span className="t-label">Track</span>
            <select value={trackId} onChange={(e) => { setTrackId(e.target.value); setGap(tracks.find((x) => x.id === e.target.value)!.gaps[0].key); }} className="mt-2 w-full rounded-xl border border-rule bg-paper-2 px-3 py-2.5">
              {tracks.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
        ) : null}
        {needsGap ? (
          <label className="block">
            <span className="t-label">Skill</span>
            <select value={gap} onChange={(e) => setGap(e.target.value)} className="mt-2 w-full rounded-xl border border-rule bg-paper-2 px-3 py-2.5">
              {t.gaps.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
            </select>
          </label>
        ) : null}
        <div className="grid grid-cols-3 gap-2">
          <label className="col-span-1 block">
            <span className="t-label">Day</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-2 w-full rounded-xl border border-rule bg-paper-2 px-2 py-2.5" required />
          </label>
          <label className="block">
            <span className="t-label">Time</span>
            <input type="time" value={time} step={900} onChange={(e) => setTime(e.target.value)} className="mt-2 w-full rounded-xl border border-rule bg-paper-2 px-2 py-2.5" required />
          </label>
          <label className="block">
            <span className="t-label">Length</span>
            <select value={dur} onChange={(e) => setDur(Number(e.target.value))} className="mt-2 w-full rounded-xl border border-rule bg-paper-2 px-2 py-2.5">
              {[15, 20, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </label>
        </div>
        <p className="t-small rounded-xl bg-paper-2 px-3 py-2 text-ink-2">{title}</p>
        {err ? <p role="alert" className="t-small text-bad">{err}</p> : null}
        <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add to my week"}</Button>
      </form>
    </Sheet>
  );
}
