import Link from "next/link";
import { ActivityGrid, Ring, TrendChart } from "@/components/charts";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Card, Empty, FoldPanel, LinkButton, PageHeader, Panel, Pill, cx, toneSoft } from "@/components/ui";
import { getTrack, TRACKS } from "@/lib/content/tracks";
import { isScored, plural, shortDate } from "@/lib/format";
import type { Viewer } from "@/lib/identity";
import { activityGrid, doneItemDates, gapName, loadActivity, masteryLabel, masteryTone, planWindow, skillStates } from "@/lib/insights";
import { newDrill, practiceSkill, startFullInterview } from "@/lib/interview/actions";
import { studentRequests } from "@/lib/network";
import { loadOnboarding } from "@/lib/onboarding/store";
import { loadResume } from "@/lib/resume";
import { loadJobs } from "@/lib/jobs";
import { PLAN_LABEL } from "@/lib/planner";
import { KIND_TONE } from "@/components/planner/kinds";
import { LocalTime } from "@/components/local-time";

// When the interview is, then the pace: the student's own answer if they gave one, else advice for that timeline.
const WHEN: Record<string, string> = {
  two_weeks: "Your interview is within 2 weeks.",
  semester: "Your interview is this semester.",
  later: "You have time before your interview.",
  none: "No interview on the calendar yet.",
};
const ADVICE: Record<string, string> = {
  two_weeks: "Aim for a full mock interview and two drills this week.",
  semester: "Steady weekly practice will get you there.",
  later: "Steady weekly practice beats a last-minute cram.",
  none: "A good time to find and close your gaps before one shows up.",
};
const PACE: Record<number, string> = { 1: "once a week", 2: "twice a week", 3: "three times a week" };

/** The line under the greeting. Uses the practice pace the student picked in setup, never a made-up one. */
export function planLine(timeline: string | undefined, pledge: number | undefined) {
  const t = timeline && timeline in WHEN ? timeline : "none";
  const pace = pledge ? PACE[pledge] : undefined;
  return `${WHEN[t]} ${pace ? `You planned to practice ${pace}.` : ADVICE[t]}`;
}

export async function StudentHome({ viewer }: { viewer: Viewer }) {
  const u = viewer.user;
  const [onboarding, act, requests, doneDates, resume, jobs] = await Promise.all([
    loadOnboarding(viewer),
    loadActivity(viewer),
    u ? studentRequests(u.id) : [],
    u ? doneItemDates(u.id) : [],
    u ? loadResume(u.id) : null,
    u ? loadJobs(u.id) : [],
  ]);
  const a = onboarding.answers;
  const lastDiag = act.diagnosed.at(-1);
  const track = getTrack(lastDiag?.trackId ?? a.trackId ?? TRACKS[0].id) ?? TRACKS[0];
  const skills = skillStates(track, act);
  const grid = activityGrid(act, doneDates);
  // readiness numbers come from full interviews only (one scoring rule; minis are early reads)
  const scored = act.diagnosed.filter((d) => isScored(d.mode));
  const lastScored = scored.at(-1);
  const prevScored = scored.filter((d) => d.trackId === lastScored?.trackId).at(-2);
  const delta = lastScored && prevScored ? lastScored.readiness - prevScored.readiness : null;

  const now = new Date();
  const weekFrom = new Date(now.getTime() - ((now.getUTCDay() + 6) % 7) * 86400000 - 86400000);
  const plan = u ? await planWindow(u.id, weekFrom, new Date(weekFrom.getTime() + 9 * 86400000)) : [];
  const planDone = plan.filter((p) => p.doneAt).length;
  const upcoming = plan.filter((p) => !p.doneAt && p.startsAt.getTime() > now.getTime() - 3600000).slice(0, 3);

  const primary = lastDiag?.primaryGap;
  const primaryTried = primary ? act.attempts.some((x) => x.gap === primary) : false;
  const first = u?.name.split(" ")[0];
  const exercises = act.attempts.length;
  const avg = exercises ? act.attempts.reduce((s, x) => s + x.score, 0) / exercises : null;
  const drills = act.attempts.filter((x) => x.source === "generated").length;
  const trend = scored.filter((d) => d.trackId === track.id);
  const path = [
    { title: "Find your gap", done: !!lastDiag, sub: lastDiag ? `${lastDiag.mode === "mini" ? "Early read" : `${lastDiag.readiness}/10`} · #1 gap: ${lastDiag.gapLabel}` : "A 3-minute mock interview" },
    { title: "Prove it", done: primaryTried, sub: primaryTried ? "Hands-on task done" : "One graded hands-on task on your gap" },
    { title: "Practice", done: drills > 0 || planDone > 0, sub: drills ? plural(drills, "drill") + " done" : "Fresh drills, planned into your week" },
    { title: "Get a mentor", done: requests.length > 0, sub: requests.length ? plural(requests.length, "request") : "15 minutes with a Penn State alum" },
  ];
  const currentStep = path.findIndex((s) => !s.done);

  return (
    <>
      <PageHeader
        title={first ? `Welcome back, ${first}.` : "Welcome."}
        description={planLine(a.timeline, a.pledge)}
        actions={
          u ? (
            <>
              {primary ? (
                <form action={newDrill.bind(null, track.id, primary)}>
                  <SubmitButton variant="secondary" pendingText="Writing your drill"><Icon name="bolt" size={16} />New drill</SubmitButton>
                </form>
              ) : null}
              <form action={startFullInterview.bind(null, track.id)}>
                <SubmitButton><Icon name="mic" size={16} />Start interview</SubmitButton>
              </form>
            </>
          ) : (
            <LinkButton href="/start">Start a mock interview</LinkButton>
          )
        }
      />

      {!u ? (
        <Card className="mb-6 flex flex-wrap items-center justify-between gap-4 border-transparent bg-lemon-soft">
          <div>
            <p className="t-card">Your progress isn&apos;t saved yet</p>
            <p className="t-small mt-1 text-ink-2">Create a free account to keep your report, unlock hands-on exercises and meet mentors.</p>
          </div>
          <LinkButton href="/start">Save my progress</LinkButton>
        </Card>
      ) : null}

      {/* Order of operation: find your gap -> prove it -> practice -> get a mentor. The current step leads the page. */}
      <section className="grid gap-3 lg:grid-cols-12">
        <Panel className="lg:col-span-8" title="Your path" hint="Four steps, in order. Repeat them for each new gap.">
          <ol className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {path.map((s, i) => {
              const current = i === currentStep;
              return (
                <li
                  key={s.title}
                  aria-current={current ? "step" : undefined}
                  className={cx("flex min-h-[104px] flex-col rounded-xl p-3", s.done ? toneSoft.mint : current ? "bg-ink text-paper" : "bg-paper-2")}
                >
                  <span className={cx("inline-flex size-6 items-center justify-center rounded-full text-[11px] font-semibold t-num", s.done ? "bg-paper/70" : current ? "bg-paper text-ink" : "bg-paper-3")}>
                    {s.done ? <Icon name="check" size={12} /> : i + 1}
                  </span>
                  <p className="mt-2 text-[14px] font-medium leading-snug">{s.title}</p>
                  <p className={cx("mt-0.5 text-[12px] leading-snug", current ? "opacity-80" : "text-ink-2")}>{s.sub}</p>
                </li>
              );
            })}
          </ol>
        </Panel>
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
          <NextStep
            signedIn={!!u}
            hasInterview={!!lastDiag}
            trackId={track.id}
            gap={primary}
            gapLabel={primary ? gapName(track.id, primary) : undefined}
            tried={primaryTried}
            drilled={drills > 0}
            hasMentor={requests.length > 0}
          />
        </div>
      </section>

      {/* Where you stand */}
      <section className={cx("mt-3 grid grid-cols-2 gap-3", grid.streak >= 2 ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
        <Kpi
          label="Interview readiness"
          ring={<Ring value={lastScored?.readiness ?? null} max={10} size={64} stroke={7} tone="lilac" label="Readiness"><span className="text-[15px] font-semibold t-num">{lastScored?.readiness ?? "–"}</span></Ring>}
          value={lastScored ? `${lastScored.readiness}/10` : "No score yet"}
          sub={delta == null ? (lastScored ? `from ${shortDate(lastScored.at)}` : lastDiag ? "A full interview gives your score" : "Take a mock interview") : delta === 0 ? "Same as last time" : `${delta > 0 ? "+" : ""}${delta} since last interview`}
          subTone={delta && delta > 0 ? "text-good" : delta && delta < 0 ? "text-bad" : undefined}
        />
        <Kpi
          label="Hands-on work"
          ring={<IconBubble name="practice" tone="peach" />}
          value={plural(exercises, "exercise")}
          sub={avg != null ? `Average score ${avg.toFixed(1)}/10` : "Prove it on real work"}
        />
        <Kpi
          label="This week's plan"
          ring={<Ring value={planDone} max={Math.max(1, plan.length)} size={64} stroke={7} tone="sky" label="Plan progress"><span className="text-[13px] font-semibold t-num">{planDone}/{plan.length}</span></Ring>}
          value={plan.length ? `${planDone} of ${plural(plan.length, "block")}` : "Not planned"}
          sub={<Link href="/planner" className="link">{plan.length ? "Open planner" : "Plan my week"}</Link>}
        />
        {/* a streak needs two weeks in a row: a first visit is not "1 week" */}
        {grid.streak >= 2 ? <Kpi
          label="Practice streak"
          ring={<IconBubble name="flame" tone="rose" />}
          value={`${plural(grid.streak, "week")}`}
          sub={`${plural(grid.activeDays, "active day")} in 18 weeks`}
        /> : null}
      </section>

      {/* Skills, then what's coming and what makes interviews personal */}
      <section className="mt-3 grid gap-3 lg:grid-cols-12">
        <Panel
          className="lg:col-span-8"
          title="Your skills"
          hint={`${track.name} · ${Object.keys(track.gaps).length} skills, from interviews and hands-on work`}
          action={<Link href={`/skills?track=${track.id}`} className="t-small text-ink-2 hover:text-ink">Skill map →</Link>}
        >
          <ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {skills.map((s) => {
              const tone = masteryTone(s.mastery);
              return (
                <li key={s.gap}>
                  <Link href={`/skills/${track.id}/${s.gap}`} className={cx("press flex h-full min-h-[92px] flex-col justify-between rounded-xl p-3", toneSoft[tone], s.gap === primary && "ring-2 ring-ink/70")}>
                    <p className="text-[13px] font-medium leading-snug">{s.name}</p>
                    <div className="mt-2 flex items-end justify-between gap-2">
                      <span className="text-[11px] font-medium opacity-90">{s.gap === primary ? "#1 gap" : masteryLabel(s.mastery)}</span>
                      <span className="text-[11px] t-num opacity-80">
                        {s.interview != null ? `${s.interview}/5` : ""}
                        {s.best != null ? ` · ${s.best}/10` : ""}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="t-meta mt-3">
            {act.attempts.length
              ? `${plural(act.attempts.length, "attempt")} · first score ${act.attempts[0].score} → best ${Math.max(...act.attempts.map((x) => x.score))}`
              : "Interview score /5 · best hands-on score /10"}
          </p>
        </Panel>

        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
          <Panel title="Coming up" hint="From your planner" action={<Link href="/planner" className="t-small text-ink-2 hover:text-ink">Planner →</Link>}>
            {upcoming.length ? (
              <ul className="flex flex-col gap-2">
                {upcoming.map((p) => (
                  <li key={p.id} className={cx("flex items-center gap-3 rounded-xl px-3 py-2.5", toneSoft[KIND_TONE[p.kind]])}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{p.title}</p>
                      <p className="text-[12px] opacity-80"><LocalTime iso={p.startsAt.toISOString()} format="day-time" fallback={shortDate(p.startsAt)} /> · {p.durationMin} min</p>
                    </div>
                    <Pill tone="neutral" className="bg-paper/70">{PLAN_LABEL[p.kind]}</Pill>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-small text-ink-2">Nothing scheduled. <Link href="/planner" className="link">Plan your week</Link> from your own goal.</p>
            )}
          </Panel>
          {u ? (
            <Panel title="Make it personal" hint="Interviews get closer to the real thing">
              <ul className="flex flex-col gap-2">
                <li>
                  <Link href="/profile" className="press flex items-center gap-3 rounded-xl bg-paper-2 px-3 py-2.5 hover:bg-paper-3">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-lilac-soft text-lilac"><Icon name="file" size={16} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-medium">{resume ? `Resume score ${resume.review.score}/10` : "Add your resume"}</span>
                      <span className="t-meta block">{resume ? "Interviews ask about your projects" : "Get a review and questions about your projects"}</span>
                    </span>
                    <Icon name="right" size={16} className="text-ink-3" />
                  </Link>
                </li>
                <li>
                  <Link href={jobs[0] ? `/jobs/${jobs[0].id}` : "/jobs"} className="press flex items-center gap-3 rounded-xl bg-paper-2 px-3 py-2.5 hover:bg-paper-3">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-soft text-sky"><Icon name="briefcase" size={16} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{jobs[0] ? jobs[0].title : "Prep for a real posting"}</span>
                      <span className="t-meta block truncate">{jobs[0] ? `${jobs[0].company} · prep brief and mock interview` : "Research the company, then practice that interview"}</span>
                    </span>
                    <Icon name="right" size={16} className="text-ink-3" />
                  </Link>
                </li>
              </ul>
            </Panel>
          ) : null}
          <Panel title="Your mentors" action={<Link href="/mentors" className="t-small text-ink-2 hover:text-ink">Find more →</Link>}>
            {requests.length ? (
              <ul className="flex flex-col gap-3">
                {requests.slice(0, 4).map((r) => (
                  <li key={r.id} className="flex items-start gap-3">
                    <Avatar name={r.mentorName} size={36} />
                    <div className="min-w-0 flex-1">
                      <Link href={`/messages/${r.id}`} className="block truncate text-[14px] font-medium hover:underline">{r.mentorName}</Link>
                      <p className="t-meta truncate">{r.title} · {r.company}</p>
                      {r.status === "accepted" ? <a className="t-meta link break-anywhere" href={`mailto:${r.mentorEmail}`}>{r.mentorEmail}</a> : null}
                    </div>
                    <Pill tone={r.status === "accepted" ? "mint" : r.status === "pending" ? "lemon" : "neutral"}>{r.status}</Pill>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-start gap-3">
                <p className="t-small text-ink-2">Penn State alumni who know exactly what you&apos;re stuck on. Ask one for 15 minutes.</p>
                <LinkButton href="/mentors" size="sm" variant="secondary">Browse mentors</LinkButton>
              </div>
            )}
          </Panel>
        </div>
      </section>

      {/* History: useful, but not what to do next, so it folds */}
      <section className="mt-3 grid gap-3 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
          <FoldPanel title="Readiness over time" hint={`${track.role}, from full interviews`} meta={plural(trend.length, "full interview")}>
            <TrendChart
              points={trend.slice(-12).map((d) => ({ label: shortDate(d.at), value: d.readiness, note: `${d.mode} · ${d.gapLabel}` }))}
              max={10}
              tone="lilac"
              height={230}
              empty={<Empty icon={<Icon name="trend" size={28} />} title="Your trend starts with a full interview" body="Each full interview adds a point here. Mini interviews give an early read, not a score." action={<LinkButton href={u ? "/interviews" : "/start"} size="sm">Take one now</LinkButton>} />}
            />
            <TrendSummary values={trend.map((d) => d.readiness)} />
          </FoldPanel>
          <FoldPanel title="Recent interviews" meta={plural(act.sessions.length, "interview")}>
            {act.sessions.length ? (
              <ul className="-mx-3 divide-y divide-rule">
                {[...act.sessions].reverse().slice(0, 5).map((s) => (
                  <li key={s.id}>
                    <Link href={s.status === "active" ? `/interview/${s.id}` : `/report/${s.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-paper-2">
                      <span className={cx("inline-flex size-9 shrink-0 items-center justify-center rounded-full", s.mode === "full" ? toneSoft.lilac : toneSoft.sky)}>
                        <Icon name="mic" size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium">{getTrack(s.trackId)?.role ?? s.trackId} · {s.mode === "mini" ? "mini" : "full"}</p>
                        <p className="t-meta truncate">{shortDate(s.at)} · {s.status === "active" ? "in progress" : s.gapLabel || "not analyzed yet"}</p>
                      </div>
                      {s.status === "active" ? <Pill>Resume</Pill> : s.readiness == null ? null : !isScored(s.mode) ? <Pill>Early read</Pill> : <Pill tone={s.readiness >= 7 ? "mint" : s.readiness >= 5 ? "sky" : "rose"}>{s.readiness}/10</Pill>}
                    </Link>
                  </li>
                ))}
                <li className="px-3 pt-3"><Link href="/interviews" className="t-small text-ink-2 hover:text-ink">See all interviews →</Link></li>
              </ul>
            ) : (
              <Empty title="No interviews yet" body="A 3-minute mini interview shows you where you stand." action={<LinkButton href={u ? "/interviews" : "/start"} size="sm">Start one</LinkButton>} />
            )}
          </FoldPanel>
        </div>
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
          <FoldPanel title="Activity" hint="Interviews, exercises and planned blocks" meta={plural(grid.activeDays, "active day")}>
            <ActivityGrid days={grid.days} />
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <Mini label="Interviews" value={act.sessions.length} />
              <Mini label="Exercises" value={act.attempts.filter((x) => x.source === "curated").length} />
              <Mini label="Drills" value={drills} />
            </div>
          </FoldPanel>
        </div>
      </section>
    </>
  );
}

function Kpi({ label, ring, value, sub, subTone }: { label: string; ring: React.ReactNode; value: React.ReactNode; sub: React.ReactNode; subTone?: string }) {
  return (
    <Card className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
      {ring}
      <div className="min-w-0">
        <p className="t-eyebrow">{label}</p>
        <p className="mt-1 text-[18px] font-semibold tracking-tight t-num">{value}</p>
        <p className={cx("t-meta mt-0.5 line-clamp-2", subTone)}>{sub}</p>
      </div>
    </Card>
  );
}

function IconBubble({ name, tone }: { name: "practice" | "flame"; tone: "peach" | "rose" }) {
  return (
    <span className={cx("inline-flex size-16 shrink-0 items-center justify-center rounded-full", toneSoft[tone])}>
      <Icon name={name} size={24} />
    </span>
  );
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-paper-2 px-2 py-2.5">
      <p className="text-[18px] font-semibold t-num">{value}</p>
      <p className="t-meta">{label}</p>
    </div>
  );
}

function NextStep({
  signedIn,
  hasInterview,
  trackId,
  gap,
  gapLabel,
  tried,
  drilled,
  hasMentor,
}: { signedIn: boolean; hasInterview: boolean; trackId: string; gap?: string; gapLabel?: string; tried: boolean; drilled: boolean; hasMentor: boolean }) {
  let title: string, body: string, cta: React.ReactNode;
  if (!hasInterview) {
    title = "Find your gap";
    body = "A short mock interview tells you which skill you'd get caught on.";
    cta = <LinkButton href={signedIn ? "/interviews" : "/start"} size="sm">Start a mock interview</LinkButton>;
  } else if (!signedIn) {
    title = "Save your report";
    body = "Create a free account to unlock the hands-on exercise for your gap.";
    cta = <LinkButton href="/start" size="sm">Save my progress</LinkButton>;
  } else if (gap && tried && drilled && !hasMentor) {
    title = `Ask a mentor about ${gapLabel}`;
    body = "You've done the work. 15 minutes with someone who does this daily turns it into a story you can tell.";
    cta = <LinkButton href="/mentors" size="sm">Find a mentor</LinkButton>;
  } else if (gap && !tried) {
    title = `Prove it: ${gapLabel}`;
    body = "Talking about it isn't doing it. One hands-on task, graded line by line.";
    cta = (
      <form action={practiceSkill.bind(null, trackId, gap)}>
        <SubmitButton size="sm">Start exercise</SubmitButton>
      </form>
    );
  } else {
    title = `Keep going: ${gapLabel}`;
    body = "A brand-new drill on your #1 gap. Short, focused, graded.";
    cta = (
      <form action={newDrill.bind(null, trackId, gap!)}>
        <SubmitButton size="sm" pendingText="Writing your drill">New drill</SubmitButton>
      </form>
    );
  }
  return (
    <section className="rounded-card bg-lilac-soft p-5 text-ink">
      <p className="t-label text-lilac">Next best step</p>
      <p className="t-card mt-2">{title}</p>
      <p className="t-small mt-1 text-ink-2">{body}</p>
      <div className="mt-4">{cta}</div>
    </section>
  );
}

/** Start → now, best and count, under the readiness chart. */
function TrendSummary({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const first = values[0];
  const last = values.at(-1)!;
  const diff = last - first;
  const tiles: [string, string, string?][] = [
    ["Started at", `${first}/10`],
    ["Now", `${last}/10`, diff > 0 ? `+${diff}` : diff < 0 ? String(diff) : undefined],
    ["Best", `${Math.max(...values)}/10`],
    ["Interviews", String(values.length)],
  ];
  return (
    <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {tiles.map(([label, value, delta]) => (
        <div key={label} className="rounded-xl bg-paper-2 px-3 py-2.5">
          <dt className="t-eyebrow">{label}</dt>
          <dd className="t-num mt-0.5 text-[17px] font-semibold">
            {value}
            {delta ? <span className={delta.startsWith("+") ? "ml-1.5 text-[12px] text-good" : "ml-1.5 text-[12px] text-bad"}>{delta}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
