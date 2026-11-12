import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AttemptForm } from "@/components/attempt-form";
import { ExerciseCard, GradeView } from "@/components/exercise-card";
import { SiteHeader } from "@/components/site-header";
import { Button, Pill } from "@/components/ui";
import { getTrack } from "@/lib/content/tracks";
import { getViewer } from "@/lib/identity";
import { newDrill } from "@/lib/interview/actions";
import { getExercise } from "@/lib/interview/service";
import { recentAttempts } from "@/lib/progress";

export const metadata: Metadata = { title: "Practice" };

export default async function PracticePage(props: PageProps<"/practice/[id]">) {
  const { id } = await props.params;
  const { session, retry } = await props.searchParams;
  const viewer = await getViewer();
  if (!viewer.user) redirect(`/sign-in?next=/practice/${id}`);
  const ex = await getExercise(id);
  if (!ex) notFound();
  const track = getTrack(ex.trackId);
  if (!track) notFound();

  const attempts = await recentAttempts(viewer, [id]);
  const latest = attempts[0];
  const showForm = !latest || retry === "1";
  const sessionId = typeof session === "string" ? session : undefined;
  const gap = track.gaps[ex.gapKey];

  return (
    <>
      <SiteHeader right={<Link href="/home" className="text-ink-2 hover:text-ink">Home</Link>} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-20 md:px-6">
        <div className="flex flex-wrap gap-2">
          <Pill tone="accent">{gap?.concept_name ?? ex.gapKey}</Pill>
          <Pill>{ex.source === "curated" ? "Hands-on exercise" : "Practice drill"}</Pill>
        </div>
        <h1 className="t-title mt-4">{ex.title}</h1>
        <div className="mt-8"><ExerciseCard {...ex.body} /></div>

        <section className="mt-10">
          {showForm ? (
            <AttemptForm exerciseId={id} sessionId={sessionId} />
          ) : (
            <>
              <GradeView score={latest.score} grade={latest.grade} />
              {attempts.length > 1 ? (
                <p className="t-meta mt-4">Attempts: {attempts.map((a) => a.score).reverse().join(" → ")}</p>
              ) : null}
              <div className="mt-8 flex flex-wrap gap-3">
                <form action={newDrill.bind(null, track.id, ex.gapKey)}>
                  <Button type="submit">New drill on this skill</Button>
                </form>
                <Link href={`/practice/${id}?retry=1${sessionId ? `&session=${sessionId}` : ""}`} className="inline-flex min-h-11 items-center rounded-full border border-rule px-5 t-label hover:bg-paper-2">Try again</Link>
                {sessionId ? <Link href={`/report/${sessionId}`} className="inline-flex min-h-11 items-center px-3 t-label text-ink-2 hover:text-ink">Back to report</Link> : null}
              </div>
            </>
          )}
        </section>
      </main>
    </>
  );
}
