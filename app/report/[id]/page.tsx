import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { Button, Card, LinkButton, Pill, ScoreBar } from "@/components/ui";
import { youtubeSearchUrl } from "@/lib/content/tracks";
import { getViewer } from "@/lib/identity";
import { newDrill, openSessionExercise } from "@/lib/interview/actions";
import { attemptsFor, diagnose, loadSession } from "@/lib/interview/service";
import { finishMiniReport } from "@/lib/onboarding/actions";
import { loadOnboarding } from "@/lib/onboarding/store";
import { MentorMatches } from "@/components/mentors/mentor-matches";

export const metadata: Metadata = { title: "Your gap report" };

export default async function ReportPage(props: PageProps<"/report/[id]">) {
  const { id } = await props.params;
  const viewer = await getViewer();
  let loaded = await loadSession(viewer, id);
  if (!loaded) notFound();
  if (loaded.session.status === "active") redirect(`/interview/${id}`);
  if (!loaded.diagnosis) {
    try {
      await diagnose(viewer, id);
    } catch (e) {
      console.error("[report] diagnose failed", e);
      return (
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 text-center">
          <h1 className="t-section">Analyzing your interview…</h1>
          <p className="t-body text-ink-2">Our AI coach is busy for a moment. Your answers are saved.</p>
          <LinkButton href={`/report/${id}`}>Try again</LinkButton>
        </main>
      );
    }
    loaded = (await loadSession(viewer, id))!;
  }
  const { track, diagnosis: d, session } = loaded;
  if (!d) notFound();

  const gap = track.gaps[d.primaryGap];
  const signedIn = !!viewer.user;
  const onboarding = await loadOnboarding(viewer);
  const inOnboarding = session.mode === "mini" && onboarding.answers.miniSessionId === id && !onboarding.answers.miniReportSeen;
  const attempts = signedIn ? await attemptsFor(viewer, { sessionId: id }) : [];
  const best = attempts.length ? Math.max(...attempts.map((a) => a.score)) : null;

  return (
    <>
      <SiteHeader right={signedIn ? <Link href="/home" className="text-ink-2 hover:text-ink">Home</Link> : null} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-20 md:px-6">
        <p className="t-meta">{track.role} · {session.mode === "mini" ? "Mini interview" : "Full interview"}</p>
        <h1 className="t-title mt-3">Your #1 gap: {gap.concept_name}</h1>
        <p className="t-body measure mt-4 text-ink-2">{gap.description}</p>

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <Card>
            <p className="t-meta">Interview readiness</p>
            <p className="t-title t-num mt-1">{d.readiness}<span className="t-section text-ink-2">/10</span></p>
          </Card>
          <Card>
            <p className="t-meta">Hands-on score</p>
            <p className="t-title t-num mt-1">{best ?? "—"}{best !== null ? <span className="t-section text-ink-2">/10</span> : null}</p>
          </Card>
        </div>

        <section className="mt-10">
          <p className="t-body measure">{d.summary}</p>
          {d.strengths.length ? (
            <div className="mt-5 flex flex-wrap gap-2">
              {d.strengths.map((s, i) => <Pill key={i} tone="good">✓ {s}</Pill>)}
            </div>
          ) : null}
        </section>

        <section className="mt-10">
          <h2 className="t-section">By skill</h2>
          <ul className="mt-5 flex flex-col gap-5">
            {[...d.gapScores].sort((a, b) => a.score - b.score).map((g) => (
              <li key={g.gap}>
                <div className="flex items-baseline justify-between gap-4">
                  <p className="t-card !text-base">{track.gaps[g.gap]?.concept_name ?? g.gap}</p>
                  <p className="t-meta t-num">{g.score}/5</p>
                </div>
                <div className="mt-2"><ScoreBar score={g.score} max={5} /></div>
                <p className="t-meta mt-2">“{g.evidence}”</p>
              </li>
            ))}
          </ul>
        </section>

        {inOnboarding || !signedIn ? (
          <Card className="mt-12 bg-accent-soft border-transparent">
            <h2 className="t-section">Next: prove it on real work</h2>
            <p className="t-body mt-3">
              We picked a hands-on {gap.concept_name.toLowerCase()} exercise for you, plus fresh drills and Penn State mentors who know this
              area. Save your report to unlock them.
            </p>
            <form action={finishMiniReport} className="mt-5">
              <Button type="submit">{signedIn ? "Continue" : "Save my report"}</Button>
            </form>
          </Card>
        ) : (
          <>
            <section className="mt-12">
              <h2 className="t-section">Close the gap</h2>
              <div className="mt-5 grid gap-3 md:grid-cols-3">
                <Card className="flex flex-col">
                  <p className="t-label">1 · Prove it</p>
                  <p className="t-small mt-2 flex-1 text-ink-2">A hands-on {gap.concept_name} task, graded line by line.</p>
                  <form action={openSessionExercise.bind(null, id)} className="mt-4">
                    <Button type="submit" className="w-full">{attempts.length ? "Try again" : "Start exercise"}</Button>
                  </form>
                </Card>
                <Card className="flex flex-col">
                  <p className="t-label">2 · Learn</p>
                  <ul className="mt-2 flex flex-1 flex-col gap-1.5 t-small">
                    <li><a className="link" href={gap.youtube_url ?? youtubeSearchUrl(gap.youtube_query)} target="_blank" rel="noreferrer">Video tutorials ↗</a></li>
                    {gap.resources.map((r) => (
                      <li key={r.url}><a className="link" href={r.url} target="_blank" rel="noreferrer">{r.title} ↗</a></li>
                    ))}
                  </ul>
                </Card>
                <Card className="flex flex-col">
                  <p className="t-label">3 · Practice</p>
                  <p className="t-small mt-2 flex-1 text-ink-2">A brand-new drill on this gap every time.</p>
                  <form action={newDrill.bind(null, track.id, d.primaryGap)} className="mt-4">
                    <Button type="submit" variant="secondary" className="w-full">New drill</Button>
                  </form>
                </Card>
              </div>
            </section>

            <section className="mt-12">
              <h2 className="t-section">Penn State people who know this</h2>
              <MentorMatches trackId={track.id} gap={d.primaryGap} />
            </section>

            <div className="mt-12 flex flex-wrap gap-3">
              <LinkButton href="/home" variant="secondary">Back to home</LinkButton>
            </div>
          </>
        )}
      </main>
    </>
  );
}
