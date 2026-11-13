import Link from "next/link";
import { Icon } from "@/components/icons";
import { Avatar, Pill } from "@/components/ui";
import { TRACKS } from "@/lib/content/tracks";
import { plural } from "@/lib/format";
import { KIND_LABEL, type RankedMentor } from "@/lib/mentors/filters";

const gapLabel = (track: string, gap: string) => TRACKS.find((t) => t.id === track)?.gaps[gap]?.concept_name ?? gap;

export function MentorCard({ m, highlightGap }: { m: RankedMentor; highlightGap?: string }) {
  const href = `/u/${m.userId}${highlightGap ? `?gap=${encodeURIComponent(highlightGap)}` : ""}`;
  return (
    <Link href={href} className="press flex h-full flex-col rounded-card border border-rule bg-paper p-4 shadow-[var(--shadow)] hover:border-ink-3">
      <div className="flex items-start gap-3">
        <Avatar name={m.name} size={44} />
        <div className="min-w-0 flex-1">
          {/* badge sits under the name so narrow cards never squeeze the name into a sliver */}
          <p className="t-card">{m.name}</p>
          <p className="t-small text-ink-2">{m.title} · {m.company}</p>
          <span className="mt-1.5 inline-flex"><Pill tone="accent"><Icon name="check" size={11} />Verified</Pill></span>
        </div>
      </div>
      <p className="t-meta mt-3">
        {KIND_LABEL[m.kind]}
        {m.psuProgram ? ` · ${m.psuProgram}` : ""}
        {m.gradYear ? ` '${String(m.gradYear).slice(-2)}` : ""}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {m.expertise.slice(0, 4).map((e) => (
          <Pill key={`${e.trackId}:${e.gapKey}`} tone={e.gapKey === highlightGap ? "mint" : "neutral"}>{gapLabel(e.trackId, e.gapKey)}</Pill>
        ))}
        {m.expertise.length > 4 ? <Pill>+{m.expertise.length - 4}</Pill> : null}
      </div>
      <p className="t-meta mt-auto flex items-center gap-1.5 pt-3">
        <span className={`size-2 rounded-full ${m.full ? "bg-ink-3" : "bg-mint"}`} />
        {m.full ? "Fully booked this month" : `${plural(m.monthlyCap - m.loadThisMonth, "spot")} left this month`}
      </p>
    </Link>
  );
}
