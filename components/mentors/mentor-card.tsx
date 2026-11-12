import Link from "next/link";
import { Pill } from "@/components/ui";
import { TRACKS } from "@/lib/content/tracks";
import { plural } from "@/lib/format";
import { KIND_LABEL, type RankedMentor } from "@/lib/mentors/filters";

const gapLabel = (track: string, gap: string) => TRACKS.find((t) => t.id === track)?.gaps[gap]?.concept_name ?? gap;

export function MentorCard({ m, highlightGap }: { m: RankedMentor; highlightGap?: string }) {
  const href = `/u/${m.userId}${highlightGap ? `?gap=${encodeURIComponent(highlightGap)}` : ""}`;
  return (
    <Link href={href} className="press block rounded-card border border-rule p-5 hover:border-ink-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="t-card break-anywhere">{m.name}</p>
          <p className="t-small break-anywhere text-ink-2">{m.title} · {m.company}</p>
        </div>
        <span className="shrink-0"><Pill tone="accent">✓ Verified</Pill></span>
      </div>
      <p className="t-meta mt-3">
        {KIND_LABEL[m.kind]}
        {m.psuProgram ? ` · ${m.psuProgram}` : ""}
        {m.gradYear ? ` '${String(m.gradYear).slice(-2)}` : ""}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {m.expertise.slice(0, 4).map((e) => (
          <Pill key={`${e.trackId}:${e.gapKey}`} tone={e.gapKey === highlightGap ? "good" : "neutral"}>{gapLabel(e.trackId, e.gapKey)}</Pill>
        ))}
        {m.expertise.length > 4 ? <Pill>+{m.expertise.length - 4}</Pill> : null}
      </div>
      <p className="t-meta mt-3">{m.full ? "Fully booked this month" : `${plural(m.monthlyCap - m.loadThisMonth, "spot")} left this month`}</p>
    </Link>
  );
}
