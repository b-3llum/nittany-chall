import type { Metadata } from "next";
import { and, avg, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BarList, TrendChart } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Avatar, Card, Empty, PageHeader, Panel, Pill, cx, toneSoft } from "@/components/ui";
import { isAdmin } from "@/lib/admin";
import { db, schema } from "@/lib/db";
import { shortDate } from "@/lib/format";
import { BEST_OPTIONS, nps } from "@/lib/feedback-options";
import { getViewer } from "@/lib/identity";
import { SubmitButton } from "@/components/submit-button";
import { approveMentor, resolveReport, suspendUser } from "@/lib/settings/actions";

export const metadata: Metadata = { title: "Admin" };

const TRACK_SHORT: Record<string, string> = {
  cybersecurity: "SOC",
  security_engineering: "SecEng",
  offensive_security: "Offsec",
  software_engineering: "SWE",
  data_science: "Data",
  ai_ml: "ML",
  cloud_devops: "Cloud",
  finance: "Finance",
  it_support: "IT",
  supply_chain: "SCM",
};
const { user, mentorProfiles: MP, reports, events, attempts, interviewSessions: S, connectionRequests: CR, feedback: FB } = schema;

async function funnel() {
  const names = ["onc_step_answered", "onc_interview_started", "interview_diagnosed", "attempt_graded", "mentor_request_sent", "mentor_request_accepted"];
  const rows = await db
    .select({ name: events.name, people: sql<number>`count(distinct coalesce(${events.userId}, ${events.anonId}))` })
    .from(events)
    .where(sql`${events.name} in (${sql.join(names.map((n) => sql`${n}`), sql`, `)})`)
    .groupBy(events.name);
  const by = Object.fromEntries(rows.map((r) => [r.name, Number(r.people)]));
  const [users] = await db.select({ n: count() }).from(user);
  return [
    ["Visitors who answered onboarding", by.onc_step_answered ?? 0],
    ["Started an interview", by.onc_interview_started ?? 0],
    ["Got a gap report", by.interview_diagnosed ?? 0],
    ["Signed up", Number(users?.n ?? 0)],
    ["Did a hands-on exercise", by.attempt_graded ?? 0],
    ["Asked a mentor", by.mentor_request_sent ?? 0],
    ["Mentor accepted", by.mentor_request_accepted ?? 0],
  ] as const;
}

/** Students with 2+ attempts on the same skill: avg first score vs avg best score. */
async function improvement() {
  const rows = await db.execute(sql`
    select avg(first_score) as first_avg, avg(best_score) as best_avg, count(*) as n from (
      select a.user_id, e.gap_key,
        cast(substring_index(group_concat(a.score order by a.created_at), ',', 1) as unsigned) as first_score,
        max(a.score) as best_score, count(*) as tries
      from attempts a join exercises e on e.id = a.exercise_id
      where a.user_id is not null
      group by a.user_id, e.gap_key
      having tries >= 2
    ) t`);
  const r = (rows[0] as unknown as Record<string, unknown>[])[0] ?? {};
  return { first: Number(r.first_avg ?? 0), best: Number(r.best_avg ?? 0), n: Number(r.n ?? 0) };
}

/** Interviews per day for the last 21 days. */
async function daily() {
  const since = new Date(Date.now() - 20 * 86400000);
  const rows = await db
    .select({ d: sql<string>`date(${S.startedAt})`, n: count() })
    .from(S)
    .where(gte(S.startedAt, since))
    .groupBy(sql`date(${S.startedAt})`);
  const by = new Map(rows.map((r) => [String(r.d).slice(0, 10), Number(r.n)]));
  return Array.from({ length: 21 }, (_, i) => {
    const d = new Date(since.getTime() + i * 86400000);
    const key = d.toISOString().slice(0, 10);
    return { label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), value: by.get(key) ?? 0 };
  });
}

export default async function Admin() {
  const viewer = await getViewer();
  if (!(await isAdmin(viewer))) redirect("/home");

  const [pendingMentors, openReports, steps, imp, [sessions], [avgScore], [requests], [userCount], days] = await Promise.all([
    db
      .select({ id: user.id, name: user.name, email: user.email, title: MP.title, company: MP.company, kind: MP.kind, createdAt: MP.createdAt })
      .from(MP)
      .innerJoin(user, eq(user.id, MP.userId))
      .where(isNull(MP.approvedAt))
      .orderBy(desc(MP.createdAt)),
    db.select().from(reports).where(eq(reports.status, "open")).orderBy(desc(reports.createdAt)),
    funnel(),
    improvement(),
    db.select({ n: count() }).from(S),
    db.select({ v: avg(attempts.score) }).from(attempts),
    db.select({ n: count() }).from(CR).where(and(eq(CR.status, "accepted"))),
    db.select({ n: count() }).from(user),
    daily(),
  ]);
  const peak = Math.max(4, ...days.map((d) => d.value));
  const fb = await db
    .select({ useful: FB.useful, gapRight: FB.gapRight, recommend: FB.recommend, best: FB.best, comment: FB.comment, createdAt: FB.createdAt, track: S.trackId })
    .from(FB)
    .leftJoin(S, eq(S.id, FB.sessionId))
    .orderBy(desc(FB.createdAt))
    .limit(500);
  const fbN = fb.length;
  const avgUseful = fbN ? fb.reduce((a, f) => a + f.useful, 0) / fbN : null;
  const score = nps(fb.map((f) => f.recommend));
  const gapCounts = (["yes", "partly", "no"] as const).map((v) => fb.filter((f) => f.gapRight === v).length);
  const bestCounts = BEST_OPTIONS.map((o) => ({ label: o.label, value: fb.filter((f) => f.best === o.value).length })).sort((a, b) => b.value - a.value);
  const comments = fb.filter((f) => f.comment).slice(0, 12);

  return (
    <>
      <PageHeader title="Admin" description="Usage, mentor approvals and reports." actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/questions" className="press inline-flex min-h-10 items-center gap-2 rounded-full border border-rule bg-paper px-4 text-[14px] font-medium"><Icon name="practice" size={16} />Question bank review</Link>
            <Link href="/admin/analytics" className="press inline-flex min-h-10 items-center gap-2 rounded-full bg-ink px-4 text-[14px] font-medium text-paper"><Icon name="chart" size={16} />Visitors and analytics</Link>
          </div>
        } />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Accounts" value={String(userCount?.n ?? 0)} tone="lilac" icon="mentors" />
        <Tile label="Interviews" value={String(sessions?.n ?? 0)} tone="sky" icon="mic" />
        <Tile label="Avg hands-on score" value={avgScore?.v ? Number(avgScore.v).toFixed(1) : "–"} tone="peach" icon="practice" />
        <Tile
          label="Improvement (2+ tries)"
          value={imp.n ? `${imp.first.toFixed(1)} → ${imp.best.toFixed(1)}` : "–"}
          sub={`${imp.n} student-skill pairs · ${requests?.n ?? 0} mentor chats accepted`}
          tone="mint"
          icon="trend"
        />
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-12">
        <Panel className="lg:col-span-7" title="Interviews per day" hint="Last 3 weeks">
          <TrendChart points={days} max={peak} tone="sky" height={200} />
        </Panel>
        <Panel className="lg:col-span-5" title="Funnel" hint="Distinct people at each step">
          <BarList tone="lilac" rows={steps.map(([label, n]) => ({ label, value: n }))} max={Math.max(1, steps[0][1], steps[3][1])} />
        </Panel>
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-12">
        <Panel className="lg:col-span-5" title="Tester feedback" hint={fbN ? `${fbN} responses` : "From the survey under each report"}>
          {fbN === 0 ? (
            <Empty title="No feedback yet" body="It appears under every report. Testers answer 4 quick questions." />
          ) : (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-lilac-soft p-3">
                  <p className="text-[11px] font-medium text-ink-2">Useful</p>
                  <p className="t-num mt-1 text-[22px] font-semibold leading-none">{avgUseful!.toFixed(1)}<span className="text-[13px] text-ink-2">/5</span></p>
                </div>
                <div className="rounded-xl bg-mint-soft p-3">
                  <p className="text-[11px] font-medium text-ink-2">NPS</p>
                  <p className="t-num mt-1 text-[22px] font-semibold leading-none">{score! > 0 ? `+${score}` : score}</p>
                </div>
                <div className="rounded-xl bg-sky-soft p-3">
                  <p className="text-[11px] font-medium text-ink-2">Gap felt right</p>
                  <p className="t-num mt-1 text-[22px] font-semibold leading-none">{Math.round(((gapCounts[0] + gapCounts[1] * 0.5) / fbN) * 100)}%</p>
                </div>
              </div>
              <BarList tone="sky" rows={[{ label: "Gap: yes", value: gapCounts[0] }, { label: "Gap: partly", value: gapCounts[1] }, { label: "Gap: no", value: gapCounts[2] }]} max={fbN} />
              <div>
                <p className="t-eyebrow mb-2">What helped most</p>
                <BarList tone="lilac" rows={bestCounts.filter((b) => b.value)} />
              </div>
            </div>
          )}
        </Panel>
        <Panel className="lg:col-span-7" title="Latest comments" hint="Newest first">
          {comments.length === 0 ? (
            <Empty title="No comments yet" />
          ) : (
            <ul className="scroll-quiet flex max-h-[460px] flex-col gap-2 overflow-y-auto">
              {comments.map((c, i) => (
                <li key={i} className="rounded-xl border border-rule p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone={c.useful >= 4 ? "mint" : c.useful === 3 ? "lemon" : "rose"}>{c.useful}/5</Pill>
                    <span className="t-meta">{(c.track && TRACK_SHORT[c.track]) ?? ""} · recommend {c.recommend}/10 · {shortDate(c.createdAt)}</span>
                  </div>
                  <p className="t-small mt-2 break-anywhere whitespace-pre-line">{c.comment}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel title={`Mentors waiting for approval (${pendingMentors.length})`}>
          {pendingMentors.length === 0 ? (
            <Empty title="All caught up" />
          ) : (
            <ul className="flex flex-col gap-2">
              {pendingMentors.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-rule p-3">
                  <Avatar name={m.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium">{m.name} <span className="t-meta">· {m.kind} · {shortDate(m.createdAt)}</span></p>
                    <p className="t-meta break-anywhere">{m.title} · {m.company} · {m.email}</p>
                  </div>
                  <div className="flex gap-2">
                    <form action={approveMentor.bind(null, m.id)}><SubmitButton size="sm">Approve</SubmitButton></form>
                    <form action={suspendUser.bind(null, m.id)}><SubmitButton variant="secondary" size="sm">Reject</SubmitButton></form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={`Open reports (${openReports.length})`}>
          {openReports.length === 0 ? (
            <Empty title="No open reports" />
          ) : (
            <ul className="flex flex-col gap-2">
              {openReports.map((r) => (
                <li key={r.id} className="rounded-xl border border-rule p-3">
                  <div className="flex items-center gap-2">
                    <Pill tone="rose">Report</Pill>
                    <p className="t-meta">About user {r.targetUserId} · {shortDate(r.createdAt)}</p>
                  </div>
                  <p className="t-small mt-2">{r.reason}</p>
                  <div className="mt-3 flex gap-2">
                    <form action={resolveReport.bind(null, r.id)}><SubmitButton variant="secondary" size="sm">Mark resolved</SubmitButton></form>
                    <form action={suspendUser.bind(null, r.targetUserId)}><SubmitButton variant="danger" size="sm">Suspend user</SubmitButton></form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </section>
    </>
  );
}

function Tile({ label, value, sub, tone, icon }: { label: string; value: string; sub?: string; tone: "lilac" | "sky" | "peach" | "mint"; icon: "mentors" | "mic" | "practice" | "trend" }) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <span className={cx("inline-flex size-12 shrink-0 items-center justify-center rounded-2xl", toneSoft[tone])}><Icon name={icon} size={20} /></span>
      <div className="min-w-0">
        <p className="t-eyebrow">{label}</p>
        <p className="mt-0.5 text-[22px] font-semibold tracking-tight t-num">{value}</p>
        {sub ? <p className="t-meta truncate">{sub}</p> : null}
      </div>
    </Card>
  );
}
