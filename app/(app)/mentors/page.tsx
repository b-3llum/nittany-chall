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
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {results.map((m) => <MentorCard key={m.userId} m={m} highlightGap={filters.gaps[0] ?? myGap?.gap} />)}
        </div>
      ) : (
        <Empty icon={<Icon name="mentors" size={28} />} title="Our first mentors are joining now" body="Check back soon. We'll show the people who know your exact gap first." />
      )}
    </>
  );
}
