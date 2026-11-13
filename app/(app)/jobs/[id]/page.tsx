import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { RefreshWhile } from "@/components/jobs/refresh-while";
import { SubmitButton } from "@/components/submit-button";
import { Card, FoldPanel, PageHeader, Panel, Pill, cx, toneSoft } from "@/components/ui";
import { getTrack } from "@/lib/content/tracks";
import { plural } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { loadActivity, masteryLabel, masteryTone, skillStates } from "@/lib/insights";
import { deleteJob, practiceJob, retryResearch } from "@/lib/job-actions";
import { loadJob } from "@/lib/jobs";

export const metadata: Metadata = { title: "Job prep" };

export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ slow?: string }> }) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in?next=/jobs");
  const { id } = await params;
  const { slow } = await searchParams;
  const job = await loadJob(viewer.user.id, id);
  if (!job) notFound();
  const a = job.analysis;
  const track = getTrack(a.track);
  const act = await loadActivity(viewer);
  const skills = track ? skillStates(track, act) : [];
  const focus = Object.entries(a.weights)
    .filter(([, w]) => w >= 2)
    .sort((x, y) => y[1] - x[1])
    .map(([gap, w]) => ({ gap, w, name: track?.gaps[gap]?.concept_name ?? gap, state: skills.find((s) => s.gap === gap) }));
  const b = job.brief;

  return (
    <>
      <RefreshWhile active={job.status === "researching"} />
      <PageHeader
        title={job.title}
        description={`${job.company}${a.team ? ` · ${a.team}` : ""} · ${a.level}`}
        actions={
          <>
            <form action={deleteJob.bind(null, job.id)}><SubmitButton variant="ghost">Remove</SubmitButton></form>
            <form action={practiceJob.bind(null, job.id)}><SubmitButton pendingText="Setting up your interview"><Icon name="mic" size={16} />Practice this interview</SubmitButton></form>
          </>
        }
      />
      {slow ? <p role="alert" className="mb-4 rounded-xl bg-lemon-soft px-4 py-3 t-small">You&apos;ve started a lot of interviews this hour. Try again in a bit.</p> : null}

      {/* Order of operation: understand the role -> prepare (what they'll ask, how to prepare) -> practice -> the research behind it (folded) */}
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
          <Card className="p-5">
            <p className="t-body">{a.summary}</p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="t-label">What they ask for</p>
                <ul className="mt-2 flex flex-wrap gap-1.5">{a.mustHave.map((m) => <li key={m}><Pill tone="lilac">{m}</Pill></li>)}</ul>
                {a.niceToHave.length ? (
                  <>
                    <p className="t-meta mt-3">Nice to have</p>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">{a.niceToHave.map((m) => <li key={m}><Pill>{m}</Pill></li>)}</ul>
                  </>
                ) : null}
              </div>
              <div>
                <p className="t-label">What you&apos;d do</p>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {a.responsibilities.map((r) => <li key={r} className="t-small flex gap-2 text-ink-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-ink-3" />{r}</li>)}
                </ul>
              </div>
            </div>
          </Card>

          <Panel title="Questions they'll likely ask" hint="Practice these out loud. Your mock interview asks the technical ones, then fills in from the skills below.">
            <ul className="flex flex-col gap-2">
              {a.questions.map((q) => (
                <li key={q.id}>
                  <details className="group rounded-xl bg-paper-2 px-4 py-3">
                    <summary className="flex cursor-pointer list-none items-start gap-3 [&::-webkit-details-marker]:hidden">
                      <Pill tone={q.kind === "technical" ? "sky" : q.kind === "behavioral" ? "mint" : "lilac"}>{q.kind === "role" ? "About the role" : q.kind === "technical" ? "Technical" : "Behavioral"}</Pill>
                      <span className="flex-1 text-[14px]">{q.q}</span>
                      <Icon name="down" size={16} className="mt-0.5 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-180" />
                    </summary>
                    <ul className="mt-3 flex flex-col gap-1 pl-1">
                      {q.covers.map((c) => <li key={c} className="t-small flex gap-2 text-ink-2"><Icon name="check" size={14} className="mt-0.5 shrink-0 text-mint" />{c}</li>)}
                    </ul>
                  </details>
                </li>
              ))}
            </ul>
          </Panel>

          {job.status === "researching" ? (
            <Panel title="Company and team research" hint="Searching the web. Usually under 30 seconds.">
              <div className="flex flex-col gap-3" aria-busy>
                <p role="status" className="t-small flex items-center gap-2 text-ink-2"><span className="dots text-sky"><span /><span /><span /></span>Researching {job.company}…</p>
                <div className="skeleton h-4 w-11/12" /><div className="skeleton h-4 w-4/5" /><div className="skeleton h-4 w-3/5" />
              </div>
            </Panel>
          ) : job.status === "failed" || !b ? (
            <Panel title="Company and team research">
              <div className="flex flex-col items-start gap-3">
                <p className="t-small text-ink-2">We couldn&apos;t finish the research this time. The interview still works from the posting.</p>
                <form action={retryResearch.bind(null, job.id)}><SubmitButton variant="secondary" size="sm" pendingText="Retrying">Try the research again</SubmitButton></form>
              </div>
            </Panel>
          ) : (
            <FoldPanel title="Company and team research" hint="The company, the team and their interview process" meta={plural(b.sources.length, "source")}>
              <div className="flex flex-col gap-5">
                {[["The company", b.company], ["The team and the work", b.team], ["Their interview process", b.process]].map(([h, text]) => (
                  <div key={h}>
                    <p className="t-label">{h}</p>
                    <p className="t-small mt-1 text-ink-2">{text}</p>
                  </div>
                ))}
                {b.sources.length ? (
                  <div>
                    <p className="t-meta">Sources</p>
                    <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                      {b.sources.map((s) => <li key={s.url}><a className="t-meta link" href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}
                    </ul>
                  </div>
                ) : null}
              </div>
            </FoldPanel>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
          {b?.prepare.length ? (
            <Panel title="How to prepare" hint="In this order">
              <ol className="flex flex-col gap-3">
                {b.prepare.map((p, i) => (
                  <li key={p} className="flex gap-3">
                    <span className="t-num inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-sky-soft text-[12px] font-semibold text-sky">{i + 1}</span>
                    <span className="t-small">{p}</span>
                  </li>
                ))}
              </ol>
            </Panel>
          ) : null}

          <Panel title="Skills this job leans on" hint="Where your mock interview goes after the posting's own questions">
            <ul className="flex flex-col gap-2">
              {focus.map((f) => {
                const m = f.state?.mastery ?? null;
                return (
                  <li key={f.gap} className="flex items-center gap-3 rounded-xl bg-paper-2 px-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-medium">{f.name}</span>
                      <span className="t-meta">{f.w === 3 ? "Central to the role" : "Important"}</span>
                    </span>
                    <span className={cx("rounded-full px-2.5 py-0.5 text-[12px] font-medium", toneSoft[masteryTone(m)])}>{masteryLabel(m)}</span>
                  </li>
                );
              })}
            </ul>
          </Panel>

          {b?.askThem.length ? (
            <FoldPanel title="Questions to ask them" meta={plural(b.askThem.length, "question")}>
              <ul className="flex flex-col gap-2">{b.askThem.map((q) => <li key={q} className="t-small rounded-xl bg-paper-2 px-3 py-2.5">{q}</li>)}</ul>
            </FoldPanel>
          ) : null}
        </div>
      </div>
    </>
  );
}
