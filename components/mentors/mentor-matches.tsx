import Link from "next/link";
import { Avatar, Pill } from "@/components/ui";
import { searchMentors, toSearchParams } from "@/lib/mentors/filters";
import { loadCandidates } from "@/lib/mentors/repo";
import { MentorCard } from "./mentor-card";

/** Top mentors for a student's gap (report page: cards; side panels: compact list). */
export async function MentorMatches({ trackId, gap, compact = false }: { trackId: string; gap: string; compact?: boolean }) {
  const all = await loadCandidates();
  const { results, relaxed } = searchMentors(all, { track: trackId, gaps: [gap], kinds: [], available: false }, gap);
  const more = `/mentors${toSearchParams({ track: trackId, gaps: [gap], kinds: [], available: false })}`;
  if (!results.length)
    return (
      <p className="t-small text-ink-2">
        We&apos;re recruiting Penn State alumni for this area right now. Check back soon, or{" "}
        <Link className="link" href="/mentors/join" prefetch={false}>become a mentor</Link> yourself someday.
      </p>
    );
  if (compact)
    return (
      <div>
        <ul className="flex flex-col gap-1">
          {results.slice(0, 3).map((m) => (
            <li key={m.userId}>
              <Link href={`/u/${m.userId}?gap=${encodeURIComponent(gap)}`} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-paper-2">
                <Avatar name={m.name} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">{m.name}</p>
                  <p className="t-meta truncate">{m.title} · {m.company}</p>
                </div>
                {m.full ? <Pill>Full</Pill> : null}
              </Link>
            </li>
          ))}
        </ul>
        <Link className="t-small mt-2 inline-block text-ink-2 hover:text-ink" href={more}>See all mentors →</Link>
      </div>
    );
  return (
    <div className="mt-5">
      {relaxed ? <p className="t-meta mb-3">No exact match yet. These mentors are in the same field.</p> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {results.slice(0, 3).map((m) => <MentorCard key={m.userId} m={m} highlightGap={gap} />)}
      </div>
      <p className="mt-4 t-small">
        <Link className="link" href={more}>See all mentors →</Link>
      </p>
    </div>
  );
}
