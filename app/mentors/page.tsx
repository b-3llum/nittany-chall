import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FilterBar } from "@/components/mentors/filter-bar";
import { MentorCard } from "@/components/mentors/mentor-card";
import { SiteHeader } from "@/components/site-header";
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
      <SiteHeader right={<Link href="/home" className="text-ink-2 hover:text-ink">Home</Link>} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 md:px-6">
        <h1 className="t-title">Penn State mentors</h1>
        <p className="t-body measure mt-3 text-ink-2">Alumni, faculty and volunteers who&apos;ll give you 15 minutes on the exact thing you&apos;re stuck on.</p>
        <div className="mt-6">
          <FilterBar
            filters={filters}
            tracks={tracks}
            myGap={myGap?.gap}
            candidates={all.map(({ kind, company, expertise, monthlyCap, loadThisMonth }) => ({ kind, company, expertise, monthlyCap, loadThisMonth }))}
          />
        </div>
        <p className="t-meta mt-4">
          {relaxed ? "No exact matches. Showing close matches instead." : plural(results.length, "mentor")}
        </p>
        {results.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((m) => <MentorCard key={m.userId} m={m} highlightGap={filters.gaps[0] ?? myGap?.gap} />)}
          </div>
        ) : (
          <p className="t-body mt-8 text-ink-2">Our first mentors are joining now. Check back soon.</p>
        )}
      </main>
    </>
  );
}
