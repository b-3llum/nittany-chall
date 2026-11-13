import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AttemptForm } from "@/components/attempt-form";
import { Sparkline } from "@/components/charts";
import { GradeView } from "@/components/exercise-card";
import { Icon } from "@/components/icons";
import { skillTone } from "@/components/skill-tone";
import { LinkButton, PageHeader, Panel, Pill } from "@/components/ui";
import { getTrack } from "@/lib/content/tracks";
import { shortDate } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { newDrill } from "@/lib/interview/actions";
import { SubmitButton } from "@/components/submit-button";
import { splitSteps } from "@/lib/steps";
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
      <PageHeader title={ex.title}>
        <div className="flex flex-wrap gap-2">
          <Pill tone={skillTone(track.id, ex.gapKey)}>{gap?.concept_name ?? ex.gapKey}</Pill>
          <Pill>{ex.source === "curated" ? "Hands-on exercise" : "Mock drill"}</Pill>
          <Pill>{track.name}</Pill>
        </div>
      </PageHeader>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-7">
          <Panel title="Scenario">
            <div className="flex flex-col gap-3">
              {ex.body.scenario.split(/\n\s*\n|\n/).filter((p) => p.trim()).map((p, i) => <p key={i} className="t-body">{p.trim()}</p>)}
            </div>
          </Panel>
          <Panel title="What you're looking at" hint="Read it like it landed in your queue">
            <pre className="scroll-quiet max-h-[520px] overflow-auto rounded-xl bg-paper-2 p-4 md:p-5 font-mono text-[14px] leading-[1.7] md:text-[15px] whitespace-pre-wrap break-words">{ex.body.artifact.join("\n")}</pre>
          </Panel>
          <section className="rounded-card bg-lilac-soft p-5">
            <p className="flex items-center gap-1.5 text-[12px] font-medium text-lilac"><Icon name="target" size={14} />Your task</p>
            {(() => {
              const steps = splitSteps(ex.body.task);
              return steps.length > 1 ? (
                <ol className="mt-3 flex flex-col gap-2.5">
                  {steps.map((s, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-paper text-[12px] font-semibold text-lilac t-num">{i + 1}</span>
                      <span className="t-body">{s}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="t-body mt-2">{steps[0]}</p>
              );
            })()}
          </section>
        </div>

        <div className="lg:col-span-5">
          <div className="flex flex-col gap-3 lg:sticky lg:top-20">
            <Panel title={showForm ? "Your answer" : "Your grade"} hint={showForm ? "Graded against a rubric, line by line" : shortDate(latest.createdAt)}>
              {showForm ? (
                <AttemptForm exerciseId={id} sessionId={sessionId} />
              ) : (
                <>
                  <GradeView score={latest.score} grade={latest.grade} />
                  <div className="mt-6 flex flex-wrap gap-2">
                    <form action={newDrill.bind(null, track.id, ex.gapKey)}>
                      <SubmitButton size="sm" pendingText="Writing your drill"><Icon name="bolt" size={14} />New drill on this skill</SubmitButton>
                    </form>
                    <LinkButton href={`/practice/${id}?retry=1${sessionId ? `&session=${sessionId}` : ""}`} size="sm" variant="secondary">Try again</LinkButton>
                    {sessionId ? <LinkButton href={`/report/${sessionId}`} size="sm" variant="ghost">Back to report</LinkButton> : null}
                  </div>
                </>
              )}
            </Panel>
            {attempts.length > 1 ? (
              <Panel title="Your attempts" hint={attempts.map((a) => a.score).reverse().join(" → ")}>
                <div className="flex items-center justify-between">
                  <span className="t-meta">First {attempts.at(-1)!.score} · best {Math.max(...attempts.map((a) => a.score))}</span>
                  <Sparkline values={attempts.map((a) => a.score).reverse()} max={10} tone="mint" width={120} height={28} />
                </div>
              </Panel>
            ) : null}
            <Link href={`/skills/${track.id}/${ex.gapKey}`} className="t-small text-ink-2 hover:text-ink">About this skill →</Link>
          </div>
        </div>
      </div>
    </>
  );
}
