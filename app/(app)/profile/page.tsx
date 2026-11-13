import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Ring } from "@/components/charts";
import { Icon } from "@/components/icons";
import { ResumeForm } from "@/components/profile/resume-form";
import { SubmitButton } from "@/components/submit-button";
import { Card, FoldPanel, PageHeader, Panel, Pill, ScoreBar } from "@/components/ui";
import { getTrack } from "@/lib/content/tracks";
import { shortDate } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { loadProfile } from "@/lib/interview/profile";
import { loadResume } from "@/lib/resume";
import { clearInterviewProfile, deleteResume } from "@/lib/resume-actions";

export const metadata: Metadata = { title: "Resume" };

const COMFORT = { nervous: "A little nervous at first", steady: "Steady", confident: "Confident" } as const;

export default async function ProfilePage() {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in?next=/profile");
  const [resume, profile] = await Promise.all([loadResume(viewer.user.id), loadProfile(`u:${viewer.user.id}`)]);
  const r = resume?.review;
  const tone = !r ? "lilac" : r.score >= 7 ? "mint" : r.score >= 5 ? "sky" : "rose";

  return (
    <>
      <PageHeader title="Your resume" description="A recruiter-style review: fix the top items first, then practice the questions interviewers will ask about it." />

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
          {!resume ? (
            <Panel title="Add your resume" hint="Get a recruiter-style review, and interview questions about your own projects">
              <ResumeForm />
            </Panel>
          ) : (
            <>
              <section className="grid gap-3 sm:grid-cols-[auto_1fr]">
                <Card className="flex items-center gap-4 p-5">
                  <Ring value={r!.score} max={10} size={84} stroke={9} tone={tone} label="Resume score">
                    <span className="text-[22px] font-semibold t-num">{r!.score}</span>
                  </Ring>
                  <div>
                    <p className="t-eyebrow">Resume score</p>
                    <p className="text-[18px] font-semibold t-num">{r!.score}/10</p>
                    <p className="t-meta">Updated {shortDate(resume.updatedAt)}</p>
                  </div>
                </Card>
                <Card className="p-5">
                  <p className="t-body">{r!.verdict}</p>
                  {r!.strengths.length ? (
                    <ul className="mt-3 flex flex-col gap-1.5">
                      {r!.strengths.map((s) => (
                        <li key={s} className="flex gap-2 text-[14px] leading-snug">
                          <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-mint-soft text-mint"><Icon name="check" size={10} /></span>
                          {s}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </Card>
              </section>

              <Panel title="What to fix" hint="Most important first">
                <ol className="stagger flex flex-col gap-4">
                  {r!.fixes.map((f, i) => (
                    <li key={f.issue} className="flex gap-3">
                      <span className="t-num inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-lemon-soft text-[12px] font-semibold text-lemon">{i + 1}</span>
                      <div>
                        <p className="text-[14px] font-medium">{f.issue}</p>
                        <p className="t-small text-ink-2">{f.suggestion}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </Panel>

              <Panel title="Questions you'll be asked about it" hint="Interviews pick one or two of these, so practice them out loud">
                <ul className="flex flex-col gap-2">
                  {resume.questions.map((q) => (
                    <li key={q.id} className="flex gap-3 rounded-xl bg-paper-2 px-4 py-3">
                      <Icon name={q.kind === "project" ? "code" : "briefcase"} size={16} className="mt-0.5 shrink-0 text-ink-2" />
                      <div className="min-w-0">
                        <p className="text-[14px]">{q.q}</p>
                        <p className="t-meta mt-1">{q.kind === "project" ? "Project" : "Experience"}{q.track !== "any" ? ` · ${getTrack(q.track)?.name ?? q.track}` : ""}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>

              {r!.rewrites.length ? (
                <FoldPanel title="Stronger bullets" hint="Replace [number] with your real figures" meta={`${r!.rewrites.length} rewrites`}>
                  <ul className="flex flex-col gap-3">
                    {r!.rewrites.map((w) => (
                      <li key={w.before} className="grid gap-2 sm:grid-cols-2">
                        <p className="rounded-xl bg-paper-2 px-4 py-3 text-[14px] text-ink-2 line-through decoration-ink-3/50">{w.before}</p>
                        <p className="rounded-xl bg-mint-soft px-4 py-3 text-[14px]">{w.after}</p>
                      </li>
                    ))}
                  </ul>
                </FoldPanel>
              ) : null}

              <FoldPanel title="Replace or delete your resume" hint={resume.fileName ? `Current: ${resume.fileName}` : "Current: pasted text"}>
                <ResumeForm replacing />
                <form action={deleteResume} className="mt-4 border-t border-rule pt-4">
                  <SubmitButton variant="ghost" size="sm" className="text-bad hover:text-bad"><Icon name="trash" size={14} />Delete my resume</SubmitButton>
                </form>
              </FoldPanel>
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
          {r?.fit.length ? (
            <Panel title="Fit by track" hint="How well your resume matches each role">
              <ul className="flex flex-col gap-5">
                {r.fit.map((f) => (
                  <li key={f.track}>
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-[14px] font-medium">{getTrack(f.track)?.role ?? f.track}</p>
                      <p className="t-meta t-num">{f.score}/10</p>
                    </div>
                    <div className="mt-2"><ScoreBar score={f.score} max={10} /></div>
                    {f.missing.length ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className="t-meta mr-1">Missing:</span>
                        {f.missing.map((m) => <Pill key={m}>{m}</Pill>)}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <FoldPanel title="What your interviewers know" hint="Picked up from your warm-up answers">
            {profile ? (
              <div className="flex flex-col gap-4">
                <p className="t-small">{profile.summary}</p>
                {profile.studies ? <p className="t-small text-ink-2"><span className="font-medium text-ink">Studies:</span> {profile.studies}</p> : null}
                {profile.projects.length ? (
                  <div>
                    <p className="t-label">Projects you mentioned</p>
                    <ul className="mt-1.5 flex flex-col gap-1">
                      {profile.projects.map((p) => <li key={p.name} className="t-small text-ink-2"><span className="font-medium text-ink">{p.name}</span>: {p.what}</li>)}
                    </ul>
                  </div>
                ) : null}
                {profile.interests.length ? <div className="flex flex-wrap gap-1.5">{profile.interests.map((i) => <Pill key={i} tone="sky">{i}</Pill>)}</div> : null}
                {profile.comfort ? <p className="t-meta">How you came across: {COMFORT[profile.comfort]}</p> : null}
                <form action={clearInterviewProfile}>
                  <SubmitButton variant="ghost" size="sm">Forget this</SubmitButton>
                </form>
              </div>
            ) : (
              <p className="t-small text-ink-2">Nothing yet. Each interview starts with a minute about you, and what you share shows up here.</p>
            )}
          </FoldPanel>
        </div>
      </div>
    </>
  );
}
