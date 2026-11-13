import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { FilterBar } from "@/components/mentors/filter-bar";
import { MentorCard } from "@/components/mentors/mentor-card";
import { Empty, LinkButton, PageHeader } from "@/components/ui";
import { TRACKS } from "@/lib/content/tracks";
import { plural } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { parseFilters, searchMentors } from "@/lib/mentors/filters";
import { loadCandidates } from "@/lib/mentors/repo";
import { loadOnboarding } from "@/lib/onboarding/store";
import { latestGap } from "@/lib/progress";

export const metadata: Metadata = { title: "Mentors" };

/** Mentor cards shown before "Show more". */
const TOP = 9;

export default async function MentorsPage(props: PageProps<"/mentors">) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in?next=/mentors");
  const sp = await props.searchParams;
  const filters = parseFilters(sp);
  const onboarding = await loadOnboarding(viewer);
  if (!filters.track) filters.track = onboarding.answers.trackId ?? TRACKS[0].id;

  const [all, myGap] = await Promise.all([loadCandidates(), latestGap(viewer)]);
  const { results, relaxed } = searchMentors(all, filters, myGap?.gap);

  const tracks = TRACKS.map((t) => ({ id: t.id, name: t.name, gaps: Object.entries(t.gaps).map(([key, g]) => ({ key, name: g.concept_name })) }));

  return (
    <>
      <PageHeader
        title="Penn State mentors"
        description="Alumni, faculty and volunteers who'll give you 15 minutes on the exact thing you're stuck on."
        actions={<LinkButton href="/messages" variant="secondary"><Icon name="messages" size={16} />My conversations</LinkButton>}
      >
        <FilterBar
          filters={filters}
          tracks={tracks}
          myGap={myGap?.gap}
          candidates={all.map(({ kind, company, expertise, monthlyCap, loadThisMonth }) => ({ kind, company, expertise, monthlyCap, loadThisMonth }))}
        />
      </PageHeader>
      <p className="t-meta mb-3">{relaxed ? "No exact matches. Showing close matches instead." : plural(results.length, "mentor")}</p>
      {results.length ? (
        <>
          {/* best matches first (search ranks by your gap and availability); the rest stay one click away */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {results.slice(0, TOP).map((m) => <MentorCard key={m.userId} m={m} highlightGap={filters.gaps[0] ?? myGap?.gap} />)}
          </div>
          {results.length > TOP ? (
            <details className="group mt-3">
              <summary className="press flex cursor-pointer list-none items-center justify-center gap-1.5 rounded-xl border border-rule py-3 text-[14px] text-ink-2 hover:bg-paper-2 hover:text-ink [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Show {plural(results.length - TOP, "more mentor")}</span>
                <span className="hidden group-open:inline">Show fewer</span>
                <Icon name="down" size={14} className="transition-transform duration-200 ease-[var(--ease-out)] group-open:rotate-180" />
              </summary>
              <div className="enter-soft mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {results.slice(TOP).map((m) => <MentorCard key={m.userId} m={m} highlightGap={filters.gaps[0] ?? myGap?.gap} />)}
              </div>
            </details>
          ) : null}
        </>
      ) : (
        <Empty icon={<Icon name="mentors" size={28} />} title="Our first mentors are joining now" body="Check back soon. We'll show the people who know your exact gap first." />
      )}
    </>
  );
}
