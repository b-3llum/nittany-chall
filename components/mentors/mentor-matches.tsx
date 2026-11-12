import Link from "next/link";
import { searchMentors, toSearchParams } from "@/lib/mentors/filters";
import { loadCandidates } from "@/lib/mentors/repo";
import { MentorCard } from "./mentor-card";

/** Top mentors for a student's gap, shown on the report. */
export async function MentorMatches({ trackId, gap }: { trackId: string; gap: string }) {
  const all = await loadCandidates();
  const { results, relaxed } = searchMentors(all, { track: trackId, gaps: [gap], kinds: [], available: false }, gap);
  if (!results.length)
    return (
      <p className="t-body mt-4 text-ink-2">
        We&apos;re recruiting Penn State alumni for this area right now. Check back soon, or{" "}
        <Link className="link" href="/mentors/join">become a mentor</Link> yourself someday.
      </p>
    );
  return (
    <div className="mt-5">
      {relaxed ? <p className="t-meta mb-3">No exact match yet. These mentors are in the same field.</p> : null}
      <div className="grid gap-3 md:grid-cols-3">
        {results.slice(0, 3).map((m) => <MentorCard key={m.userId} m={m} highlightGap={gap} />)}
      </div>
      <p className="mt-4 t-small">
        <Link className="link" href={`/mentors${toSearchParams({ track: trackId, gaps: [gap], kinds: [], available: false })}`}>See all mentors →</Link>
      </p>
    </div>
  );
}
