import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ring, Sparkline } from "@/components/charts";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { MentorMatches } from "@/components/mentors/mentor-matches";
import { Empty, LinkButton, PageHeader, Panel, Pill, cx, toneSoft } from "@/components/ui";
import { getTrack, youtubeSearchUrl } from "@/lib/content/tracks";
import { plural, shortDate } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { loadActivity, masteryLabel, masteryTone, skillStates } from "@/lib/insights";
import { newDrill, practiceSkill } from "@/lib/interview/actions";

export const metadata: Metadata = { title: "Skill" };

export default async function SkillPage(props: PageProps<"/skills/[track]/[gap]">) {
  const { track: trackId, gap } = await props.params;
  const track = getTrack(trackId);
  if (!track || !(gap in track.gaps)) notFound();
  const g = track.gaps[gap];
  const viewer = await getViewer();
  const act = await loadActivity(viewer);
  const s = skillStates(track, act).find((x) => x.gap === gap)!;
  const tone = masteryTone(s.mastery);
  const tries = act.attempts.filter((a) => a.trackId === track.id && a.gap === gap).reverse();
  const isStudent = (viewer.user?.role ?? "student") === "student";
  const slow = (await props.searchParams).slow === "1";

  return (
    <>
      {slow ? <p role="alert" className="mb-4 rounded-xl bg-lemon-soft px-4 py-3 t-small">You&apos;ve made a lot of drills this hour. Try one of the curated exercises, or come back in a bit.</p> : null}
      <PageHeader
        title={g.concept_name}
        description={g.description}
        actions={
          isStudent ? (
            viewer.user ? (
              <>
                <form action={newDrill.bind(null, track.id, gap)}><SubmitButton variant="secondary" pendingText="Writing your drill"><Icon name="bolt" size={16} />New drill</SubmitButton></form>
                <form action={practiceSkill.bind(null, track.id, gap)}><SubmitButton><Icon name="practice" size={16} />Start exercise</SubmitButton></form>
              </>
            ) : (
              <LinkButton href="/start">Find out where you stand</LinkButton>
            )
          ) : null
        }
      >
        <div className="flex flex-wrap gap-2">
          <Pill tone="neutral">{track.name}</Pill>
          {isStudent ? <Pill tone={tone}>{masteryLabel(s.mastery)}</Pill> : null}
        </div>
      </PageHeader>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
          <Panel title="What interviewers ask" hint="Practice saying these out loud">
            <ol className="flex flex-col gap-2">
              {g.sample_questions.map((q, i) => (
                <li key={i} className="flex gap-3 rounded-xl bg-paper-2 px-4 py-3">
                  <span className="t-num text-[13px] font-semibold text-ink-3">{String(i + 1).padStart(2, "0")}</span>
                  <span className="t-small">{q}</span>
                </li>
              ))}
            </ol>
          </Panel>

          {isStudent ? (
            <Panel title="What your interviews showed" hint="Exact feedback from each scored interview">
              {s.evidence.length ? (
                <ol className="relative flex flex-col gap-4 border-l border-rule pl-5">
                  {s.evidence.map((e, i) => (
                    <li key={i} className="relative">
                      <span className={cx("absolute -left-[27px] top-1 size-3 rounded-full ring-4 ring-paper", e.score >= 4 ? "bg-mint" : e.score >= 3 ? "bg-sky" : "bg-rose")} />
                      <p className="t-meta">{shortDate(e.at)} · {e.score}/5</p>
                      <p className="t-small mt-1">“{e.text}”</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <Empty title="No interview evidence yet" body="Take a mock interview and this skill gets scored with a quote from your answer." />
              )}
            </Panel>
          ) : null}

          <Panel title="Hands-on exercises" hint={`${plural(track.exercises.filter((e) => e.gap === gap).length, "exercise")} for this skill`} bodyClassName="px-2 pb-2">
            <ul className="divide-y divide-rule">
              {track.exercises.filter((e) => e.gap === gap).map((e) => {
                const best = tries.filter((t) => t.exerciseId === e.id).reduce<number | null>((m, t) => Math.max(m ?? 0, t.score), null);
                return (
                  <li key={e.id}>
                    <Link href={viewer.user ? `/practice/${e.id}` : `/sign-in?next=/practice/${e.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-paper-2">
                      <span className={cx("inline-flex size-9 shrink-0 items-center justify-center rounded-xl", toneSoft.peach)}><Icon name="practice" size={16} /></span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium">{e.title}</p>
                        <p className="t-meta line-clamp-1">{e.scenario}</p>
                      </div>
                      {best != null ? <Pill tone={best >= 7 ? "mint" : best >= 5 ? "sky" : "rose"}>Best {best}/10</Pill> : <Icon name="arrow" size={16} className="text-ink-3" />}
                    </Link>
                  </li>
                );
              })}
              {tries.filter((t) => t.source === "generated").slice(0, 5).map((t) => (
                <li key={t.id}>
                  <Link href={`/practice/${t.exerciseId}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-paper-2">
                    <span className={cx("inline-flex size-9 shrink-0 items-center justify-center rounded-xl", toneSoft.sky)}><Icon name="bolt" size={16} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium">{t.title}</p>
                      <p className="t-meta">Your drill · {shortDate(t.at)}</p>
                    </div>
                    <Pill tone={t.score >= 7 ? "mint" : t.score >= 5 ? "sky" : "rose"}>{t.score}/10</Pill>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
          {isStudent ? (
            <Panel title="Your mastery">
              <div className="flex items-center gap-4">
                <Ring value={s.mastery == null ? null : Math.round(s.mastery * 100)} max={100} size={84} stroke={8} tone={tone === "neutral" ? "neutral" : tone} label="Mastery">
                  <span className="text-[16px] font-semibold t-num">{s.mastery == null ? "–" : `${Math.round(s.mastery * 100)}%`}</span>
                </Ring>
                <dl className="grid flex-1 grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-paper-2 py-2"><dt className="t-meta">Interview</dt><dd className="text-[16px] font-semibold t-num">{s.interview ?? "–"}<span className="text-ink-3">/5</span></dd></div>
                  <div className="rounded-xl bg-paper-2 py-2"><dt className="t-meta">Hands-on</dt><dd className="text-[16px] font-semibold t-num">{s.best ?? "–"}<span className="text-ink-3">/10</span></dd></div>
                </dl>
              </div>
              {s.history.length > 1 ? (
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="t-meta">Interview trend</span>
                  <Sparkline values={s.history} max={5} tone={tone === "neutral" ? "accent" : tone} width={120} height={28} />
                </div>
              ) : null}
            </Panel>
          ) : null}

          <Panel title="Learn">
            <ul className="flex flex-col gap-1">
              <li>
                <a href={g.youtube_url ?? youtubeSearchUrl(g.youtube_query)} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-paper-2">
                  <span className={cx("inline-flex size-8 items-center justify-center rounded-lg", toneSoft.rose)}><Icon name="play" size={14} /></span>
                  <span className="t-small flex-1">Video tutorials</span>
                  <Icon name="external" size={14} className="text-ink-3" />
                </a>
              </li>
              {g.resources.map((r) => (
                <li key={r.url}>
                  <a href={r.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-paper-2">
                    <span className={cx("inline-flex size-8 items-center justify-center rounded-lg", toneSoft.sky)}><Icon name="book" size={14} /></span>
                    <span className="t-small flex-1">{r.title}</span>
                    <Icon name="external" size={14} className="text-ink-3" />
                  </a>
                </li>
              ))}
            </ul>
          </Panel>

          {viewer.user ? (
            <Panel title="Mentors who know this">
              <MentorMatches trackId={track.id} gap={gap} compact />
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
