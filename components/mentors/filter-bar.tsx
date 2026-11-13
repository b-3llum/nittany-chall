"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, cx } from "@/components/ui";
import { plural } from "@/lib/format";
import {
  activeCount,
  KIND_LABEL,
  matches,
  toSearchParams,
  type MentorCandidate,
  type MentorFilters,
} from "@/lib/mentors/filters";

type Lite = Pick<MentorCandidate, "kind" | "company" | "expertise" | "monthlyCap" | "loadThisMonth">;

export function FilterBar({
  filters,
  tracks,
  candidates,
  myGap,
}: {
  filters: MentorFilters;
  tracks: { id: string; name: string; gaps: { key: string; name: string }[] }[];
  candidates: Lite[];
  myGap?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<MentorFilters>(filters);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const commit = (f: MentorFilters) => {
    setOpen(false);
    router.push(`${pathname}${toSearchParams(f)}`, { scroll: true });
  };
  // live "Show N mentors" before applying (the count is a preview, not a commit)
  const count = useMemo(() => candidates.filter((c) => matches(c as MentorCandidate, draft)).length, [candidates, draft]);

  const track = tracks.find((t) => t.id === filters.track) ?? tracks[0];
  const gapName = (k: string) => tracks.flatMap((t) => t.gaps).find((g) => g.key === k)?.name ?? k;
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const pills: { label: string; remove: MentorFilters }[] = [
    ...filters.gaps.map((g) => ({ label: gapName(g), remove: { ...filters, gaps: filters.gaps.filter((x) => x !== g) } })),
    ...filters.kinds.map((k) => ({ label: KIND_LABEL[k], remove: { ...filters, kinds: filters.kinds.filter((x) => x !== k) } })),
    ...(filters.company ? [{ label: `“${filters.company}”`, remove: { ...filters, company: undefined } }] : []),
    ...(filters.available ? [{ label: "Available now", remove: { ...filters, available: false } }] : []),
  ];

  const chip = (on: boolean) =>
    cx("press shrink-0 whitespace-nowrap rounded-full border px-4 py-2 t-small", on ? "border-accent bg-accent-soft text-accent" : "border-rule hover:border-ink-2");

  return (
    <div className="sticky top-0 z-10 -mx-4 bg-paper px-4 py-3 md:-mx-6 md:px-6">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {myGap && !filters.gaps.includes(myGap) ? (
          <button className={chip(false)} onClick={() => commit({ ...filters, gaps: [myGap] })}>Matches my gap</button>
        ) : null}
        <button className={chip(filters.available)} onClick={() => commit({ ...filters, available: !filters.available })}>Available now</button>
        <button className={chip(filters.kinds.includes("alum"))} onClick={() => commit({ ...filters, kinds: toggle(filters.kinds, "alum") })}>Alumni</button>
        <button className={cx(chip(activeCount(filters) > 0), "ml-auto")} onClick={() => { setDraft(filters); setOpen(true); }}>
          Filters{activeCount(filters) ? ` · ${activeCount(filters)}` : ""}
        </button>
      </div>

      {pills.length ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {pills.map((p) => (
            <button key={p.label} onClick={() => commit(p.remove)} className="press hit inline-flex min-h-9 max-w-full items-center gap-2 rounded-full bg-paper-2 px-3 py-1.5 t-small" aria-label={`Remove filter ${p.label}`}>
              {p.label} <span aria-hidden>✕</span>
            </button>
          ))}
          <button className="t-small link text-ink-2" onClick={() => commit({ track: filters.track, gaps: [], kinds: [], available: false })}>Clear all</button>
        </div>
      ) : null}

      {open ? (
        <div role="dialog" aria-modal="true" aria-labelledby="filters-title" className="backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setOpen(false)}>
          <div className="sheet flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-paper sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-rule px-6 py-4">
              <h2 id="filters-title" className="t-card">Filters</h2>
              <button aria-label="Close" onClick={() => setOpen(false)} className="text-xl text-ink-2">✕</button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-5">
              <fieldset>
                <legend className="t-label">Skill they can help with · {track.name}</legend>
                <div className="mt-3 flex flex-wrap gap-2">
                  {track.gaps.map((g) => (
                    <button key={g.key} aria-pressed={draft.gaps.includes(g.key)} className={chip(draft.gaps.includes(g.key))} onClick={() => setDraft({ ...draft, track: track.id, gaps: toggle(draft.gaps, g.key) })}>
                      {g.name}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="mt-6">
                <legend className="t-label">Who</legend>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[]).map((k) => (
                    <button key={k} aria-pressed={draft.kinds.includes(k)} className={chip(draft.kinds.includes(k))} onClick={() => setDraft({ ...draft, kinds: toggle(draft.kinds, k) })}>
                      {KIND_LABEL[k]}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="mt-6 block">
                <span className="t-label">Company</span>
                <input value={draft.company ?? ""} onChange={(e) => setDraft({ ...draft, company: e.target.value || undefined })} placeholder="Any company" className="mt-2 block w-full rounded-xl border border-rule bg-paper px-4 py-3 t-body outline-none focus:border-accent" />
              </label>
              <label className="mt-6 flex items-center gap-3">
                <input type="checkbox" checked={draft.available} onChange={(e) => setDraft({ ...draft, available: e.target.checked })} />
                <span className="t-body">Only mentors with spots left this month</span>
              </label>
            </div>
            <div className="pb-safe flex items-center justify-between border-t border-rule px-6 pt-4">
              <button className="t-small link" onClick={() => setDraft({ track: draft.track, gaps: [], kinds: [], available: false })}>Clear all</button>
              <Button onClick={() => commit(draft)}>{count === 0 ? "Show close matches" : `Show ${plural(count, "mentor")}`}</Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
