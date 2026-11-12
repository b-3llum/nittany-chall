import type { Metadata } from "next";
import { and, avg, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { BarList, TrendChart } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Avatar, Button, Card, Empty, PageHeader, Panel, Pill, cx, toneSoft } from "@/components/ui";
import { isAdmin } from "@/lib/admin";
import { db, schema } from "@/lib/db";
import { shortDate } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { approveMentor, resolveReport, suspendUser } from "@/lib/settings/actions";

export const metadata: Metadata = { title: "Admin" };

const { user, mentorProfiles: MP, reports, events, attempts, interviewSessions: S, connectionRequests: CR } = schema;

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

  return (
    <>
      <PageHeader title="Admin" description="Usage, mentor approvals and reports." />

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
                    <form action={approveMentor.bind(null, m.id)}><Button type="submit" size="sm">Approve</Button></form>
                    <form action={suspendUser.bind(null, m.id)}><Button variant="secondary" size="sm" type="submit">Reject</Button></form>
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
                    <form action={resolveReport.bind(null, r.id)}><Button variant="secondary" size="sm" type="submit">Mark resolved</Button></form>
                    <form action={suspendUser.bind(null, r.targetUserId)}><Button variant="danger" size="sm" type="submit">Suspend user</Button></form>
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
