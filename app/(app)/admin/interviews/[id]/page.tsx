import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { Ring } from "@/components/charts";
import { Icon } from "@/components/icons";
import { RichText } from "@/components/interview/parts";
import { LocalTime } from "@/components/local-time";
import { FeedbackPair, QuestionReviewList, StudyList } from "@/components/report/review";
import { Avatar, Card, FoldPanel, PageHeader, Panel, Pill, ScoreBar, cx } from "@/components/ui";
import { isAdmin } from "@/lib/admin";
import { visitorLabel } from "@/lib/analytics";
import { getTrack } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import { track as logEvent } from "@/lib/events";
import { plural } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { cleanTags } from "@/lib/interview/prompts";
import { postingTopics } from "@/lib/interview/flow";

export const metadata: Metadata = { title: "Interview (admin)" };

const { interviewSessions: S, interviewTurns: T, diagnoses: D, user: U, onboardingState: O } = schema;

/**
 * Read-only admin view of anyone's interview, to see where people struggle and improve the experience.
 * Nothing here can change the interview, re-grade it or contact the person, and every view is logged.
 */
export default async function AdminInterview(props: PageProps<"/admin/interviews/[id]">) {
  const viewer = await getViewer();
  if (!(await isAdmin(viewer))) redirect("/home");
  const { id } = await props.params;

  const [[s], turns, [d]] = await Promise.all([
    db.select().from(S).where(eq(S.id, id)).limit(1),
    db.select().from(T).where(eq(T.sessionId, id)).orderBy(asc(T.idx)),
    db.select().from(D).where(eq(D.sessionId, id)).limit(1),
  ]);
  if (!s) notFound();
  const track = getTrack(s.trackId);
  const [who] = s.userId ? await db.select({ name: U.name, email: U.email }).from(U).where(eq(U.id, s.userId)).limit(1) : [];
  const [setup] = s.anonId ? await db.select({ answers: O.answers }).from(O).where(eq(O.anonId, s.anonId)).limit(1) : [];
  await logEvent(viewer, "admin_viewed_interview", { sessionId: id });

  const label = visitorLabel(s.anonId);
  const answers = setup?.answers ?? {};
  const setupBits = ["year", "goal", "timeline", "experience"].map((k) => (typeof answers[k] === "string" ? `${k}: ${String(answers[k]).replaceAll("_", " ")}` : null)).filter(Boolean);
  const topics = postingTopics(s.settings?.custom);
  const gapName = (g: string) => topics[g] ?? track?.gaps[g]?.concept_name ?? g;
  const candidateAnswers = turns.filter((t) => t.speaker === "candidate");

  return (
    <>
      <PageHeader
        title={d && track ? `#1 gap: ${gapName(d.primaryGap)}` : "Interview (not graded)"}
        description={`${track?.name ?? s.trackId} · ${s.mode === "mini" ? "mini" : "full"} interview · ${plural(candidateAnswers.length, "answer")}${s.settings?.job ? ` · practicing for ${s.settings.job.title} at ${s.settings.job.company}` : ""}`}
        actions={<Link href="/admin/analytics" className="t-small text-ink-2 hover:text-ink">← Analytics</Link>}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="lemon"><Icon name="shield" size={12} />Admin view · read-only · this view is logged</Pill>
          {who ? <Pill tone="lilac">{who.name} · {who.email}</Pill> : <Pill>Anonymous{label ? ` · ${label}` : ""}</Pill>}
          <Pill><LocalTime iso={s.startedAt.toISOString()} format="day-time" /></Pill>
          {setupBits.map((b) => <Pill key={b!}>{b}</Pill>)}
        </div>
      </PageHeader>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
          {d ? (
            <>
              <Card className="flex items-start gap-4 p-5">
                <Ring value={d.readiness} max={10} size={72} stroke={8} tone={d.readiness >= 7 ? "mint" : d.readiness >= 5 ? "sky" : "rose"} label="Readiness">
                  <span className="t-num text-[18px] font-semibold">{d.readiness}</span>
                </Ring>
                <div className="min-w-0">
                  <p className="t-eyebrow">Readiness {d.readiness}/10</p>
                  <p className="t-body mt-1">{d.summary}</p>
                  {d.extras?.why ? <p className="t-small mt-2 text-ink-2"><span className="font-medium text-ink">Why:</span> {d.extras.why}</p> : null}
                </div>
              </Card>
              <Panel title="By skill">
                <ul className="flex flex-col gap-4">
                  {[...d.gapScores].sort((a, b) => a.score - b.score).map((g) => (
                    <li key={g.gap}>
                      <div className="flex items-baseline justify-between gap-4">
                        <p className="text-[14px] font-medium">{gapName(g.gap)}</p>
                        <p className="t-meta t-num">{g.score}/5</p>
                      </div>
                      <div className="mt-2"><ScoreBar score={g.score} max={5} /></div>
                      <p className="t-meta mt-2">“{g.evidence}”</p>
                    </li>
                  ))}
                </ul>
              </Panel>
              {d.review?.length ? (
                <FoldPanel title="Question by question" meta={plural(d.review.length, "question")} open>
                  <QuestionReviewList items={d.review} gapName={gapName} />
                </FoldPanel>
              ) : null}
              {d.extras?.study?.length ? (
                <FoldPanel title="What they should look into" meta={plural(d.extras.study.length, "topic")}>
                  <StudyList items={d.extras.study} />
                </FoldPanel>
              ) : null}
              {d.extras?.pitch || d.extras?.story ? (
                <FoldPanel title="How they came across">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <FeedbackPair title="Intro" good={d.extras.pitch?.good ?? []} improve={d.extras.pitch?.improve ?? []} />
                    <FeedbackPair title="Experience story" good={d.extras.story?.good ?? []} improve={d.extras.story?.improve ?? []} />
                  </div>
                </FoldPanel>
              ) : null}
            </>
          ) : (
            <Card className="p-5"><p className="t-body text-ink-2">This interview was never graded (it was left before the end).</p></Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
          <Panel title="Transcript" hint={plural(candidateAnswers.length, "answer")} bodyClassName="px-3 pb-3">
            <ol className="scroll-quiet flex max-h-[720px] flex-col gap-3 overflow-y-auto px-2">
              {turns.map((t) => {
                const me = t.speaker === "candidate";
                return (
                  <li key={t.id} className={cx("flex gap-2", me && "flex-row-reverse")}>
                    {me ? null : <Avatar name={track?.interviewer.name ?? "I"} size={26} tone="lilac" />}
                    <div className={cx("min-w-0 max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-[13px] leading-relaxed", me ? "rounded-br-md bg-ink text-paper" : "rounded-bl-md bg-paper-2")}>
                      <RichText text={cleanTags(t.text)} />
                      {t.viaVoice ? <Icon name="mic" size={11} className="ml-1 inline opacity-60" /> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Panel>
        </div>
      </div>
    </>
  );
}
