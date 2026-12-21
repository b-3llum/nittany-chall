import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Ring } from "@/components/charts";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { MentorMatches } from "@/components/mentors/mentor-matches";
import { Avatar, Card, FoldPanel, LinkButton, PageHeader, Panel, Pill, ScoreBar, cx, toneSoft } from "@/components/ui";
import { youtubeSearchUrl } from "@/lib/content/tracks";

import { getViewer } from "@/lib/identity";
import { newDrill, openSessionExercise } from "@/lib/interview/actions";
import { cleanTags } from "@/lib/interview/prompts";
import { DeliveryPanel, FeedbackPair, QuestionReviewList, StudyList } from "@/components/report/review";
import { RichText } from "@/components/interview/parts";
import { FeedbackForm } from "@/components/report/feedback-form";
import { SharePanel } from "@/components/report/share-panel";
import { shareFor, shareUrl } from "@/lib/share";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { deliveryStats, fillerCount, wordCount } from "@/lib/delivery";
import { isScored, midSentence, plural, readinessBand, shortDate } from "@/lib/format";
import { attemptsFor, diagnose, loadSession } from "@/lib/interview/service";
import { postingTopics } from "@/lib/interview/flow";
import { finishMiniReport } from "@/lib/onboarding/actions";
import { loadOnboarding } from "@/lib/onboarding/store";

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
        <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center">
          <h1 className="t-section">Analyzing your interview…</h1>
          <p className="t-body text-ink-2">Our AI coach is busy for a moment. Your answers are saved.</p>
          <LinkButton href={`/report/${id}`}>Try again</LinkButton>
        </div>
      );
    }
    loaded = (await loadSession(viewer, id))!;
  }
  const { track, diagnosis: d, session, turns } = loaded;
  if (!d) notFound();

  const gap = track.gaps[d.primaryGap];
  // job interviews: name skills the way the posting does; the track skill stays the practice area behind them
  const job = session.settings?.job;
  const topics = postingTopics(session.settings?.custom);
  const name = (g: string) => topics[g] ?? track.gaps[g]?.concept_name ?? g;
  const topic = topics[d.primaryGap];
  const signedIn = !!viewer.user;
  const onboarding = await loadOnboarding(viewer);
  const inOnboarding = session.mode === "mini" && onboarding.answers.miniSessionId === id && !onboarding.answers.miniReportSeen;
  const attempts = signedIn ? await attemptsFor(viewer, { sessionId: id }) : [];
  const best = attempts.length ? Math.max(...attempts.map((a) => a.score)) : null;
  const ready = d.readiness >= 7 ? "mint" : d.readiness >= 5 ? "sky" : "rose";
  // the number is explained by the answers: how many of the technical answers were solid
  const answered = d.review?.length ?? 0;
  const solid = (d.review ?? []).filter((r) => r.verdict === "strong").length;
  const early = !isScored(session.mode);
  const band = readinessBand(d.readiness);
  const locked = inOnboarding || !signedIn;
  const [gaveFeedback] = await db
    .select({ id: schema.feedback.id })
    .from(schema.feedback)
    .where(and(eq(schema.feedback.sessionId, id), viewer.user ? eq(schema.feedback.userId, viewer.user.id) : eq(schema.feedback.anonId, viewer.anonId)))
    .limit(1);
  // only a scored (full) interview can be shared: the card shows a readiness number
  const share = viewer.user && session.userId === viewer.user.id && !locked && isScored(session.mode) ? await shareFor(id, viewer.user.id) : undefined;
  // hints the interviewer gave, per technical question number
  const hints: Record<number, number> = {};
  let qn = 0;
  for (const t of turns) {
    if (t.speaker !== "interviewer") continue;
    if (t.meta?.opens) qn = t.meta.stage === "technical" ? (t.meta.q ?? 0) : 0;
    if (t.meta?.hint && qn) hints[qn] = (hints[qn] ?? 0) + 1;
  }
  const delivery = deliveryStats(
    turns
      .filter((t) => t.speaker === "candidate")
      .map((t) => ({ words: wordCount(t.text.replaceAll("```", "")), fillers: t.viaVoice ? fillerCount(t.text) : 0, ms: t.meta?.ms, voice: t.viaVoice })),
  );

  return (
    <>
      <PageHeader
        title={`Your #1 gap: ${topic ?? gap.concept_name}`}
        description={topic ? `What the ${job?.title ?? "job"} posting asks for. The drills and exercises below practice the closest skill we cover: ${gap.concept_name}.` : gap.description}
        actions={
          locked ? (
            <form action={finishMiniReport}><SubmitButton>{signedIn ? "Continue" : "Save my report"}</SubmitButton></form>
          ) : (
            <>
              <form action={newDrill.bind(null, track.id, d.primaryGap)}><SubmitButton variant="secondary" pendingText="Writing your drill"><Icon name="bolt" size={16} />New drill</SubmitButton></form>
              <form action={openSessionExercise.bind(null, id)}><SubmitButton><Icon name="practice" size={16} />{attempts.length ? "Try again" : "Start exercise"}</SubmitButton></form>
            </>
          )
        }
      >
        <div className="flex flex-wrap gap-2">
          <Pill>{track.role}</Pill>
          <Pill tone={session.mode === "mini" ? "sky" : "lilac"}>{session.mode === "mini" ? "Mini interview" : "Full interview"}</Pill>
          <Pill>With {track.interviewer.name}, AI interviewer</Pill>
          {session.settings?.style === "internship" ? <Pill tone="mint">Internship screen · basics</Pill> : null}
          {job ? <Pill tone="peach">{job.title}{job.company ? ` · ${job.company}` : ""}</Pill> : null}
          <Pill>{shortDate(session.startedAt)}</Pill>
        </div>
      </PageHeader>

      {/* Order of operation: where you stand -> what to do next -> the evidence (folded) -> people who can help. */}
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
          <section className="grid gap-3 sm:grid-cols-2">
            {early ? (
              // two answers are too few for a fair number: an early read, and the way to a real score
              <Card className="flex items-center gap-4 p-4">
                <Ring value={d.readiness} max={10} size={72} stroke={8} tone={ready} label="Early read">
                  <Icon name="trend" size={20} />
                </Ring>
                <div>
                  <p className="t-eyebrow">Early read</p>
                  <p className="mt-1 text-[18px] font-semibold">{band}</p>
                  <p className="t-meta mt-0.5">From {plural(answered, "answer")}. A full interview gives your score.</p>
                </div>
              </Card>
            ) : (
              <Card className="flex items-center gap-4 p-4">
                <Ring value={d.readiness} max={10} size={72} stroke={8} tone={ready} label="Interview readiness">
                  <span className="text-[18px] font-semibold t-num">{d.readiness}</span>
                </Ring>
                <div>
                  <p className="t-eyebrow">{session.settings?.style === "internship" ? "Internship readiness" : "Interview readiness"}</p>
                  <p className="mt-1 text-[18px] font-semibold t-num">{d.readiness}/10</p>
                  {answered ? <p className="t-meta mt-0.5">{solid} of {plural(answered, "answer")} solid</p> : null}
                </div>
              </Card>
            )}
            <Card className="flex items-center gap-4 p-4">
              <Ring value={best} max={10} size={72} stroke={8} tone="peach" label="Hands-on score">
                <span className="text-[18px] font-semibold t-num">{best ?? "–"}</span>
              </Ring>
              <div>
                <p className="t-eyebrow">Hands-on score</p>
                <p className="mt-1 text-[18px] font-semibold t-num">{best != null ? `${best}/10` : "Not yet"}</p>
              </div>
            </Card>
          </section>

          <Panel title="Summary" hint={d.extras?.checked != null ? "Checked against your transcript" : undefined}>
            <p className="t-body">{d.summary}</p>
            {d.extras?.why ? (
              <p className="t-small mt-3 rounded-xl bg-paper-2 px-4 py-3 text-ink-2">
                <span className="font-medium text-ink">{early ? "Why this read" : <>Why <span className="t-num">{d.readiness}/10</span></>}:</span> {d.extras.why} The score comes from how each answer went; only the substance counts. Delivery and filler words never change it.
              </p>
            ) : null}
            {d.strengths.length ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {d.strengths.map((s, i) => <Pill key={i} tone="mint"><Icon name="check" size={12} />{s}</Pill>)}
              </div>
            ) : null}
          </Panel>

          {locked ? (
            <section className="rounded-card bg-lilac-soft p-6">
              <h2 className="t-section">Next: prove it on real work</h2>
              <p className="t-body mt-2 text-ink-2">
                We picked a hands-on {midSentence(gap.concept_name)} exercise for you, plus fresh drills and Penn State mentors who know this area. Save your report to unlock them.
              </p>
              <form action={finishMiniReport} className="mt-5">
                <SubmitButton>{signedIn ? "Continue" : "Save my report"}</SubmitButton>
              </form>
            </section>
          ) : (
            <Panel title="Close the gap" hint="Do these in order">
              <ol className="grid gap-2 sm:grid-cols-2">
                <Step n={1} tone="peach" title="Prove it" body={`A hands-on ${gap.concept_name} task, graded line by line.`} />
                <Step n={2} tone="sky" title="Learn" body={<>{topic ? <><a className="link" href={youtubeSearchUrl(`${topic} explained`)} target="_blank" rel="noreferrer">{topic} videos</a> · </> : null}<a className="link" href={gap.youtube_url ?? youtubeSearchUrl(gap.youtube_query)} target="_blank" rel="noreferrer">{topic ? `${gap.concept_name} videos` : "Videos"}</a>{gap.resources.slice(0, 2).map((r) => <span key={r.url}> · <a className="link" href={r.url} target="_blank" rel="noreferrer">{r.title}</a></span>)}</>} />
                <Step n={3} tone="lilac" title="Practice" body="A brand-new drill on this gap every time." />
                <Step n={4} tone="mint" title="Plan it" body={<a className="link" href="/planner">Put it in your week</a>} />
              </ol>
            </Panel>
          )}

          <FoldPanel title="By skill" hint="Lowest first, with the moment from your answer that decided it" meta={plural(d.gapScores.length, "skill")} open>
            <ul className="stagger flex flex-col gap-5">
              {[...d.gapScores].sort((a, b) => a.score - b.score).map((g) => (
                <li key={g.gap}>
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="text-[14px] font-medium">{name(g.gap)}</p>
                    <p className="t-meta t-num">{g.score}/5</p>
                  </div>
                  <div className="mt-2"><ScoreBar score={g.score} max={5} /></div>
                  <p className="t-meta mt-2">“{g.evidence}”</p>
                </li>
              ))}
            </ul>
          </FoldPanel>

          {d.review?.length ? (
            <FoldPanel title="Question by question" hint="What a strong answer covers, and which points you hit" meta={plural(d.review.length, "question")}>
              <QuestionReviewList items={d.review} gapName={name} hints={hints} />
            </FoldPanel>
          ) : null}

          {d.extras?.study?.length ? (
            <FoldPanel title="What to look into next" hint="From the points you missed, most useful first" meta={plural(d.extras.study.length, "topic")}>
              <StudyList items={d.extras.study} />
            </FoldPanel>
          ) : null}

          {d.extras?.pitch?.good.length || d.extras?.pitch?.improve.length || d.extras?.story?.good.length || d.extras?.story?.improve.length ? (
            <FoldPanel title="How you came across" hint="Your intro and your experience story. Not scored.">
              <div className="grid gap-5 sm:grid-cols-2">
                <FeedbackPair title="Your intro" good={d.extras.pitch?.good ?? []} improve={d.extras.pitch?.improve ?? []} />
                <FeedbackPair title="Your experience story" good={d.extras.story?.good ?? []} improve={d.extras.story?.improve ?? []} />
              </div>
            </FoldPanel>
          ) : null}

          {locked ? null : (
            <Panel title="Penn State people who know this">
              <MentorMatches trackId={track.id} gap={d.primaryGap} />
            </Panel>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
          {gaveFeedback ? null : (
            <Panel title="Help us improve" hint="4 quick questions · 30 seconds">
              <FeedbackForm sessionId={id} />
            </Panel>
          )}

          {delivery ? (
            <FoldPanel title="Delivery coach" hint="How you came across, not just what you said">
              <DeliveryPanel d={delivery} />
            </FoldPanel>
          ) : null}

          <FoldPanel title="Transcript" meta={plural(turns.filter((t) => t.speaker === "candidate").length, "answer")}>
            <ol className="scroll-quiet -mx-2 flex max-h-[560px] flex-col gap-3 overflow-y-auto px-2">
              {turns.map((t) => {
                const me = t.speaker === "candidate";
                return (
                  <li key={t.id} className={cx("flex gap-2", me && "flex-row-reverse")}>
                    {me ? null : <Avatar name={track.interviewer.name} size={26} tone="lilac" />}
                    <div className={cx("min-w-0 max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-[13px] leading-relaxed", me ? "rounded-br-md bg-ink text-paper" : "rounded-bl-md bg-paper-2")}>
                      {t.meta?.q && !me ? <span className="mb-0.5 block text-[11px] font-medium text-ink-3">Question {t.meta.q}</span> : null}
                      <RichText text={cleanTags(t.text)} />
                      {t.viaVoice ? <Icon name="mic" size={11} className="ml-1 inline opacity-60" /> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </FoldPanel>

          {share !== undefined ? (
            <FoldPanel title="Share your result" hint="Optional · you can turn it off anytime">
              <SharePanel sessionId={id} share={share ? { url: shareUrl(share.id), showName: share.showName, views: share.views } : null} />
            </FoldPanel>
          ) : null}
        </div>
      </div>
    </>
  );
}

function Step({ n, tone, title, body }: { n: number; tone: "peach" | "sky" | "lilac" | "mint"; title: string; body: React.ReactNode }) {
  return (
    <li className="flex gap-3 rounded-xl bg-paper-2 p-3">
      <span className={cx("inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold", toneSoft[tone])}>{n}</span>
      <div>
        <p className="text-[14px] font-medium">{title}</p>
        <p className="t-small text-ink-2">{body}</p>
      </div>
    </li>
  );
}
