import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, gte } from "drizzle-orm";
import { redirect } from "next/navigation";
import { BarList, TrendChart } from "@/components/charts";
import { Icon } from "@/components/icons";
import { LocalTime } from "@/components/local-time";
import { Avatar, Card, Chips, Empty, PageHeader, Panel, Pill, cx } from "@/components/ui";
import { isAdmin } from "@/lib/admin";
import { visitorLabel } from "@/lib/analytics";
import { getTrack } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import { plural } from "@/lib/format";
import { getViewer } from "@/lib/identity";

export const metadata: Metadata = { title: "Analytics" };

const { visits: V, events: E, user: U, feedback: FB, interviewSessions: S, attempts: A, diagnoses: D } = schema;
const RANGES = [7, 30, 90] as const;

/** Friendly names for logged events. */
const EVENT: Record<string, string> = {
  onc_step_answered: "Answered a setup step",
  onc_step_skipped: "Skipped a setup step",
  onc_interview_started: "Started the mini interview",
  interview_started: "Started an interview",
  interview_ended_early: "Ended an interview early",
  interview_diagnosed: "Got a report",
  attempt_graded: "Finished a hands-on exercise",
  drill_generated: "Generated a drill",
  feedback_sent: "Sent report feedback",
  resume_reviewed: "Had resume reviewed",
  job_added: "Added a job posting",
  share_created: "Shared a result card",
  message_sent: "Sent a message",
  mentor_request_sent: "Asked a mentor",
  mentor_request_accepted: "Accepted a mentor request",
  mentor_profile_saved: "Saved mentor profile",
};
const eventName = (n: string) => EVENT[n] ?? n.replaceAll("_", " ");

type Step = { at: Date; kind: "page" | "event"; text: string };

export default async function Analytics(props: PageProps<"/admin/analytics">) {
  const viewer = await getViewer();
  if (!(await isAdmin(viewer))) redirect("/home");
  const sp = await props.searchParams;
  const days = RANGES.find((d) => String(d) === sp.days) ?? 7;
  const now = new Date();
  const since = new Date(now.getTime() - days * 86400000);

  const [visits, events, users, feedback, sessions, attempts] = await Promise.all([
    db.select().from(V).where(gte(V.createdAt, since)).orderBy(desc(V.createdAt)).limit(20000),
    db.select().from(E).where(gte(E.createdAt, since)).orderBy(desc(E.createdAt)).limit(20000),
    db.select({ id: U.id, name: U.name, email: U.email, role: U.role, status: U.status, createdAt: U.createdAt }).from(U).orderBy(desc(U.createdAt)),
    db.select().from(FB).orderBy(desc(FB.createdAt)).limit(100),
    db
      .select({ id: S.id, userId: S.userId, anonId: S.anonId, trackId: S.trackId, mode: S.mode, status: S.status, at: S.startedAt, readiness: D.readiness })
      .from(S)
      .leftJoin(D, eq(D.sessionId, S.id))
      .orderBy(desc(S.startedAt)),
    db.select({ userId: A.userId }).from(A),
  ]);
  const byId = new Map(users.map((u) => [u.id, u]));

  // ── visitors: one per browser label; events join through the same keyed hash of the anonymous cookie
  type Visitor = { label: string; userIds: Set<string>; pages: number; actions: number; first: Date; last: Date; ip?: string | null; country?: string | null; device?: string | null; browser?: string | null; os?: string | null; ref?: string | null; utm?: string | null; steps: Step[] };
  const vmap = new Map<string, Visitor>();
  const touch = (label: string, at: Date) => {
    let v = vmap.get(label);
    if (!v) vmap.set(label, (v = { label, userIds: new Set(), pages: 0, actions: 0, first: at, last: at, steps: [] }));
    if (at < v.first) v.first = at;
    if (at > v.last) v.last = at;
    return v;
  };
  let privateViews = 0;
  for (const r of visits) {
    if (!r.visitor) {
      privateViews++;
      continue;
    }
    const v = touch(r.visitor, r.createdAt);
    v.pages++;
    if (r.userId) v.userIds.add(r.userId);
    // rows are newest first: the first one seen holds the latest device/IP; the oldest holds the entry referrer
    v.ip ??= r.ipPrefix;
    v.country ??= r.country;
    v.device ??= r.device;
    v.browser ??= r.browser;
    v.os ??= r.os;
    if (r.referrer) v.ref = r.referrer;
    if (r.utm) v.utm = r.utm;
    v.steps.push({ at: r.createdAt, kind: "page", text: r.path });
  }
  for (const e of events) {
    const label = visitorLabel(e.anonId);
    if (!label) continue;
    const v = touch(label, e.createdAt);
    v.actions++;
    if (e.userId) v.userIds.add(e.userId);
    const track = typeof e.props?.track === "string" ? getTrack(e.props.track)?.name : undefined;
    v.steps.push({ at: e.createdAt, kind: "event", text: eventName(e.name) + (track ? ` · ${track}` : "") });
  }
  const visitorList = [...vmap.values()].sort((a, b) => b.last.getTime() - a.last.getTime());
  const userVisitor = new Map<string, Visitor>();
  for (const v of visitorList) for (const id of v.userIds) if (!userVisitor.has(id)) userVisitor.set(id, v);

  // ── headline numbers
  const views = visits.length;
  const visitorCount = vmap.size;
  const newAccounts = users.filter((u) => u.createdAt >= since).length;
  const started = events.filter((e) => e.name === "interview_started" || e.name === "onc_interview_started").length;

  // ── per day, top pages, sources, devices
  const perDay = Array.from({ length: days }, (_, i) => {
    const d = new Date(since.getTime() + (i + 1) * 86400000);
    const key = d.toISOString().slice(0, 10);
    const set = new Set(visits.filter((r) => r.createdAt.toISOString().slice(0, 10) === key).map((r) => r.visitor ?? `p${r.id}`));
    return { label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), value: set.size, note: `${plural(set.size, "visitor")}` };
  });
  const tally = (xs: (string | null | undefined)[], n = 8) => {
    const m = new Map<string, number>();
    for (const x of xs) if (x) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([label, value]) => ({ label, value }));
  };
  const pageGroup = (p: string) => p.replace(/\/[a-z0-9]{16,}(?=\/|$)/gi, "/[id]");
  const topPages = tally(visits.map((r) => pageGroup(r.path)));
  const sources = tally([...vmap.values()].map((v) => (v.utm ? `campaign: ${v.utm}` : (v.ref ?? "direct / unknown"))));
  const devices = tally([...vmap.values()].map((v) => `${v.device ?? "?"} · ${v.browser ?? "?"} · ${v.os ?? "?"}`), 6);

  const qs = (d: number) => (d === 7 ? "/admin/analytics" : `/admin/analytics?days=${d}`);

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Who is trying Gapcheck and what they do, to improve the experience. Visitors are labeled by an anonymous browser id; IPs are truncated (last part hidden); browsers asking not to be tracked are only counted."
        actions={<Link href="/admin" className="t-small text-ink-2 hover:text-ink">← Admin</Link>}
      >
        <Chips active={String(days)} items={RANGES.map((d) => ({ key: String(d), href: qs(d), label: `Last ${d} days` }))} />
      </PageHeader>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Kpi label="Visitors" value={visitorCount} sub={privateViews ? `+ ${plural(privateViews, "private view")}` : "unique browsers"} />
        <Kpi label="Page views" value={views} sub={visitorCount ? `${(views / Math.max(1, visitorCount)).toFixed(1)} per visitor` : "–"} />
        <Kpi label="New accounts" value={newAccounts} sub={`${users.length} in total`} />
        <Kpi label="Interviews started" value={started} sub={`${plural(sessions.length, "interview")} all time`} />
        <Kpi label="Actions" value={events.length} sub="interviews, exercises, messages…" />
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-12">
        <Panel className="lg:col-span-8" title="Visitors per day" hint="Unique browsers">
          <TrendChart points={perDay} max={Math.max(4, ...perDay.map((d) => d.value))} tone="lilac" height={190} empty={<Empty title="No visits yet" body="Page views appear here as people browse." />} />
        </Panel>
        <Panel className="lg:col-span-4" title="Where they come from" hint="First referring site or campaign tag">
          {sources.length ? <BarList rows={sources} tone="sky" /> : <p className="t-small text-ink-2">No visits yet.</p>}
        </Panel>
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-12">
        <Panel className="lg:col-span-7" title="Top pages">
          {topPages.length ? <BarList rows={topPages} tone="lilac" /> : <p className="t-small text-ink-2">No visits yet.</p>}
        </Panel>
        <Panel className="lg:col-span-5" title="Devices" hint="Device · browser · system">
          {devices.length ? <BarList rows={devices} tone="mint" /> : <p className="t-small text-ink-2">No visits yet.</p>}
        </Panel>
      </section>

      <Panel className="mt-3" title="Every interview" hint={`${plural(sessions.length, "interview")}, newest first · opening one is read-only and logged`} bodyClassName="px-2 pb-2">
        {sessions.length ? (
          <>
            <InterviewRows rows={sessions.slice(0, 15)} byId={byId} />
            {sessions.length > 15 ? (
              <details className="group">
                <summary className="press mx-1 mt-1 flex cursor-pointer list-none items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13px] text-ink-2 hover:bg-paper-2 hover:text-ink [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">Show all {sessions.length} interviews</span>
                  <span className="hidden group-open:inline">Show fewer</span>
                  <Icon name="down" size={14} className="transition-transform duration-200 ease-[var(--ease-out)] group-open:rotate-180" />
                </summary>
                <InterviewRows rows={sessions.slice(15)} byId={byId} />
              </details>
            ) : null}
          </>
        ) : (
          <div className="px-3 pb-3"><Empty title="No interviews yet" /></div>
        )}
      </Panel>
      <Panel className="mt-3" title="Accounts" hint={`${users.length} accounts · last seen from this period`} bodyClassName="px-2 pb-2">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead>
              <tr className="t-eyebrow">
                {["Person", "Role", "Joined", "Last seen", "Interviews", "Exercises", "Feedback", "Visitor", "Network", "Device"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {users.map((u) => {
                const v = userVisitor.get(u.id);
                return (
                  <tr key={u.id} className="align-top">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={u.name} size={28} />
                        <div className="min-w-0">
                          <p className="font-medium">{u.name}</p>
                          <p className="t-meta break-anywhere">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><Pill tone={u.role === "mentor" ? "mint" : u.role === "faculty" ? "sky" : "lilac"}>{u.role}</Pill>{u.status !== "active" ? <Pill tone="rose" className="ml-1">{u.status}</Pill> : null}</td>
                    <td className="px-3 py-2.5 text-ink-2"><LocalTime iso={u.createdAt.toISOString()} format="day-time" /></td>
                    <td className="px-3 py-2.5 text-ink-2">{v ? <LocalTime iso={v.last.toISOString()} format="day-time" /> : "–"}</td>
                    <td className="px-3 py-2.5 t-num">
                      {(() => {
                        const mine = sessions.filter((s) => s.userId === u.id);
                        return mine.length ? (
                          <details>
                            <summary className="link cursor-pointer list-none [&::-webkit-details-marker]:hidden">{mine.length}</summary>
                            <ul className="mt-1 flex flex-col gap-0.5">
                              {mine.map((s) => (
                                <li key={s.id}><Link href={`/admin/interviews/${s.id}`} className="t-meta link whitespace-nowrap">{getTrack(s.trackId)?.name.replace("Cybersecurity: ", "") ?? s.trackId} {s.mode}{s.readiness != null ? ` · ${s.readiness}/10` : ""}</Link></li>
                              ))}
                            </ul>
                          </details>
                        ) : 0;
                      })()}
                    </td>
                    <td className="px-3 py-2.5 t-num">{attempts.filter((a) => a.userId === u.id).length}</td>
                    <td className="px-3 py-2.5 t-num">{feedback.filter((f) => f.userId === u.id).length}</td>
                    <td className="px-3 py-2.5 font-mono text-[12px]">{v?.label ?? "–"}</td>
                    <td className="px-3 py-2.5 font-mono text-[12px] text-ink-2">{v ? `${v.ip ?? "–"}${v.country ? ` · ${v.country}` : ""}` : "–"}</td>
                    <td className="px-3 py-2.5 text-ink-2">{v ? `${v.device} · ${v.browser}` : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel className="mt-3" title="Visitors and what they did" hint={`${plural(visitorList.length, "visitor")} · newest first · open one to see their path`} bodyClassName="px-2 pb-2">
        {visitorList.length ? (
          <ul className="divide-y divide-rule">
            {visitorList.slice(0, 80).map((v) => {
              const people = [...v.userIds].map((id) => byId.get(id)).filter(Boolean);
              const steps = [...v.steps].sort((a, b) => a.at.getTime() - b.at.getTime()).slice(-60);
              return (
                <li key={v.label}>
                  <details className="group">
                    <summary className="press flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-3 py-3 hover:bg-paper-2 [&::-webkit-details-marker]:hidden">
                      <span className="w-[86px] shrink-0 font-mono text-[12px] font-semibold">{v.label}</span>
                      <span className="min-w-[160px] flex-1 text-[14px]">
                        {people.length ? people.map((p) => <span key={p!.id} className="mr-2 font-medium">{p!.name}</span>) : <span className="text-ink-2">Anonymous</span>}
                        <span className="t-meta ml-1">{plural(v.pages, "page")} · {plural(v.actions, "action")}</span>
                      </span>
                      <span className="t-meta w-[150px] font-mono">{v.ip ?? "–"}{v.country ? ` · ${v.country}` : ""}</span>
                      <span className="t-meta w-[150px]">{v.device} · {v.browser} · {v.os}</span>
                      <span className="t-meta w-[140px] truncate">{v.utm ? `campaign: ${v.utm}` : (v.ref ?? "direct")}</span>
                      <span className="t-meta w-[120px] text-right"><LocalTime iso={v.last.toISOString()} format="day-time" /></span>
                      <Icon name="down" size={14} className="text-ink-3 transition-transform duration-200 ease-[var(--ease-out)] group-open:rotate-180" />
                    </summary>
                    {sessions.some((s) => visitorLabel(s.anonId) === v.label || (s.userId && v.userIds.has(s.userId))) ? (
                      <p className="mb-2 ml-[98px] flex flex-wrap gap-2 pl-4">
                        {sessions.filter((s) => visitorLabel(s.anonId) === v.label || (s.userId && v.userIds.has(s.userId))).slice(0, 8).map((s) => (
                          <Link key={s.id} href={`/admin/interviews/${s.id}`} className="t-meta link">{getTrack(s.trackId)?.name ?? s.trackId} {s.mode}{s.readiness != null ? ` · ${s.readiness}/10` : ""}</Link>
                        ))}
                      </p>
                    ) : null}
                    <ol className="enter-soft mb-3 ml-[98px] flex flex-col gap-1 border-l border-rule pl-4">
                      {steps.map((s, i) => (
                        <li key={i} className="flex items-baseline gap-3 text-[13px]">
                          <span className="t-meta w-[110px] shrink-0"><LocalTime iso={s.at.toISOString()} format="day-time" /></span>
                          {s.kind === "page" ? <span className="font-mono text-[12px] text-ink-2">{s.text}</span> : <span className={cx("font-medium")}><Icon name="bolt" size={12} className="mr-1 inline text-accent" />{s.text}</span>}
                        </li>
                      ))}
                    </ol>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="px-3 pb-3"><Empty title="No visitors in this period" body="Page views start recording as soon as this version is live." /></div>
        )}
      </Panel>

      <Panel className="mt-3" title="Report feedback, with who sent it" hint={plural(feedback.length, "answer")} bodyClassName="px-2 pb-2">
        {feedback.length ? (
          <ul className="divide-y divide-rule">
            {feedback.map((f) => {
              const who = f.userId ? byId.get(f.userId)?.name : null;
              return (
                <li key={f.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-3 py-3">
                  <span className="w-[160px] shrink-0 text-[14px] font-medium">{who ?? <span className="font-mono text-[12px] text-ink-2">{visitorLabel(f.anonId) ?? "anonymous"}</span>}</span>
                  <span className="t-meta w-[220px]">useful {f.useful}/5 · gap right: {f.gapRight} · recommend {f.recommend}/10{f.best ? ` · best: ${f.best}` : ""}</span>
                  <span className="t-small min-w-[200px] flex-1 text-ink-2">{f.comment || "–"}</span>
                  <span className="t-meta"><LocalTime iso={f.createdAt.toISOString()} format="day-time" /></span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="px-3 pb-3"><Empty title="No feedback yet" /></div>
        )}
      </Panel>
    </>
  );
}

function Kpi({ label, value, sub }: { label: string; value: number; sub: string }) {
  return (
    <Card className="p-4">
      <p className="t-eyebrow">{label}</p>
      <p className="t-num mt-1 text-[24px] font-semibold tracking-tight">{value}</p>
      <p className="t-meta mt-0.5">{sub}</p>
    </Card>
  );
}

type SessionRow = { id: string; userId: string | null; anonId: string | null; trackId: string; mode: string; status: string; at: Date; readiness: number | null };

function InterviewRows({ rows, byId }: { rows: SessionRow[]; byId: Map<string, { name: string }> }) {
  return (
    <ul className="divide-y divide-rule">
      {rows.map((s) => {
        const who = s.userId ? byId.get(s.userId)?.name : null;
        return (
          <li key={s.id}>
            <Link href={`/admin/interviews/${s.id}`} className="press flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-3 py-2.5 hover:bg-paper-2">
              <span className="w-[160px] shrink-0 text-[14px] font-medium">{who ?? <span className="font-mono text-[12px] text-ink-2">{visitorLabel(s.anonId) ?? "anonymous"}</span>}</span>
              <span className="t-meta min-w-[200px] flex-1">{getTrack(s.trackId)?.name ?? s.trackId} · {s.mode}{s.status === "active" ? " · not finished" : ""}</span>
              {s.readiness != null ? <Pill tone={s.readiness >= 7 ? "mint" : s.readiness >= 5 ? "sky" : "rose"}>{s.readiness}/10</Pill> : <Pill>no score</Pill>}
              <span className="t-meta w-[120px] text-right"><LocalTime iso={s.at.toISOString()} format="day-time" /></span>
              <Icon name="right" size={14} className="text-ink-3" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}