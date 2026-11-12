import type { Metadata } from "next";
import { and, avg, count, desc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { Button, Card } from "@/components/ui";
import { isAdmin } from "@/lib/admin";
import { db, schema } from "@/lib/db";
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

export default async function Admin() {
  const viewer = await getViewer();
  if (!(await isAdmin(viewer))) redirect("/home");

  const [pendingMentors, openReports, steps, imp, [sessions], [avgScore], [requests]] = await Promise.all([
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
  ]);

  return (
    <>
      <SiteHeader right={<Link href="/home" className="text-ink-2 hover:text-ink">Home</Link>} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 md:px-6">
        <h1 className="t-title">Admin</h1>

        <section className="mt-10 grid gap-3 sm:grid-cols-3">
          <Card><p className="t-meta">Interviews</p><p className="t-title t-num mt-1">{sessions?.n ?? 0}</p></Card>
          <Card><p className="t-meta">Avg hands-on score</p><p className="t-title t-num mt-1">{avgScore?.v ? Number(avgScore.v).toFixed(1) : "—"}</p></Card>
          <Card>
            <p className="t-meta">Improvement (students with 2+ tries)</p>
            <p className="t-title t-num mt-1">{imp.n ? `${imp.first.toFixed(1)} → ${imp.best.toFixed(1)}` : "—"}</p>
            <p className="t-meta mt-1">{imp.n} student-skill pairs · {requests?.n ?? 0} mentor chats accepted</p>
          </Card>
        </section>

        <section className="mt-12">
          <h2 className="t-section">Funnel</h2>
          <ul className="mt-5 divide-y divide-rule border-y border-rule">
            {steps.map(([label, n]) => (
              <li key={label} className="flex justify-between py-3"><span className="t-body">{label}</span><span className="t-card t-num">{n}</span></li>
            ))}
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="t-section">Mentors waiting for approval ({pendingMentors.length})</h2>
          <ul className="mt-5 flex flex-col gap-3">
            {pendingMentors.map((m) => (
              <li key={m.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="t-card !text-base">{m.name} <span className="t-meta">· {m.kind}</span></p>
                    <p className="t-meta break-anywhere">{m.title} · {m.company} · {m.email}</p>
                  </div>
                  <div className="flex gap-2">
                    <form action={approveMentor.bind(null, m.id)}><Button type="submit">Approve</Button></form>
                    <form action={suspendUser.bind(null, m.id)}><Button variant="secondary" type="submit">Reject</Button></form>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="t-section">Open reports ({openReports.length})</h2>
          <ul className="mt-5 flex flex-col gap-3">
            {openReports.map((r) => (
              <li key={r.id}>
                <Card>
                  <p className="t-meta">About user {r.targetUserId} · {r.createdAt.toLocaleString()}</p>
                  <p className="t-body mt-2">{r.reason}</p>
                  <div className="mt-3 flex gap-2">
                    <form action={resolveReport.bind(null, r.id)}><Button variant="secondary" type="submit">Mark resolved</Button></form>
                    <form action={suspendUser.bind(null, r.targetUserId)}><Button variant="danger" type="submit">Suspend user</Button></form>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
