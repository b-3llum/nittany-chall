import type { Metadata } from "next";
import Link from "next/link";
import { TrendChart } from "@/components/charts";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Chips, Empty, LinkButton, PageHeader, Panel, Pill, cx, toneSoft } from "@/components/ui";
import { getTrack, TRACKS } from "@/lib/content/tracks";
import { plural, shortDate } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { gapName, loadActivity } from "@/lib/insights";
import { startFullInterview } from "@/lib/interview/actions";

export const metadata: Metadata = { title: "Interviews" };

export default async function InterviewsPage(props: PageProps<"/interviews">) {
  const viewer = await getViewer();
  const sp = await props.searchParams;
  const filter = typeof sp.track === "string" && getTrack(sp.track) ? sp.track : "all";
  const act = await loadActivity(viewer);
  const sessions = [...act.sessions].reverse().filter((s) => filter === "all" || s.trackId === filter);
  const diag = act.diagnosed.filter((d) => filter === "all" || d.trackId === filter);
  const avg = diag.length ? diag.reduce((a, d) => a + d.readiness, 0) / diag.length : null;
  const best = diag.length ? Math.max(...diag.map((d) => d.readiness)) : null;
  const minutes = act.sessions.filter((s) => s.status !== "active").length * 12;

  return (
    <>
      <PageHeader
        title="Interviews"
        description="Every mock interview you've done, scored the same way so you can see yourself improve."
        actions={!viewer.user ? <LinkButton href="/start">Try a mini interview</LinkButton> : null}
      >
        <Chips
          active={filter}
          items={[{ key: "all", href: "/interviews", label: "All" }, ...TRACKS.map((t) => ({ key: t.id, href: `/interviews?track=${t.id}`, label: t.name }))]}
        />
      </PageHeader>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Interviews" value={String(sessions.length)} tone="lilac" />
        <Stat label="Average readiness" value={avg != null ? `${avg.toFixed(1)}/10` : "–"} tone="sky" />
        <Stat label="Best readiness" value={best != null ? `${best}/10` : "–"} tone="mint" />
        <Stat label="Time practising" value={`~${plural(minutes, "minute")}`} tone="peach" />
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-12">
        <Panel className="lg:col-span-8" title="Readiness over time" hint="Hover a point for details">
          <TrendChart
            points={diag.slice(-16).map((d) => ({ label: shortDate(d.at), value: d.readiness, note: `${getTrack(d.trackId)?.name} · ${d.mode}` }))}
            max={10}
            tone="lilac"
            empty={<Empty title="No scored interviews yet" body="Your first one takes about 3 minutes." />}
          />
        </Panel>
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
          {TRACKS.map((t, i) => (
            <section key={t.id} className={cx("rounded-card p-4", i % 2 ? toneSoft.sky : toneSoft.lilac)}>
              <div className="flex items-center gap-3">
                <Avatar name={t.interviewer.name} size={40} tone="neutral" />
                <div className="min-w-0 flex-1 text-ink">
                  <p className="text-[14px] font-semibold">{t.interviewer.name}</p>
                  <p className="truncate text-[12px] text-ink-2">{t.interviewer.title} · {t.interviewer.company}</p>
                </div>
              </div>
              <p className="mt-3 text-[13px] text-ink">{t.role}</p>
              <p className="text-[12px] text-ink-2">{t.interview_questions} questions · about 12 minutes · voice or text</p>
              <div className="mt-3">
                {viewer.user ? (
                  <form action={startFullInterview.bind(null, t.id)}>
                    <SubmitButton size="sm"><Icon name="mic" size={14} />Start with {t.interviewer.name}</SubmitButton>
                  </form>
                ) : (
                  <LinkButton href="/start" size="sm">Try it free</LinkButton>
                )}
              </div>
            </section>
          ))}
        </div>
      </section>

      <Panel className="mt-3" title="History" hint={plural(sessions.length, "interview")} bodyClassName="px-2 pb-2">
        {sessions.length === 0 ? (
          <div className="px-3 pb-3"><Empty title="Nothing here yet" body="Start with any interviewer above." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[14px]">
              <thead>
                <tr className="t-eyebrow">
                  <th className="px-3 py-2 font-medium">Interview</th>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">#1 gap</th>
                  <th className="px-3 py-2 font-medium">Readiness</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-paper-2">
                    <td className="px-3 py-3">
                      <Link href={s.status === "active" ? `/interview/${s.id}` : `/report/${s.id}`} className="flex items-center gap-3 font-medium">
                        <span className={cx("inline-flex size-8 shrink-0 items-center justify-center rounded-full", s.mode === "full" ? toneSoft.lilac : toneSoft.sky)}><Icon name="mic" size={14} /></span>
                        {getTrack(s.trackId)?.role ?? s.trackId} · {s.mode}
                      </Link>
                    </td>
                    <td className="t-small px-3 py-3 text-ink-2">{shortDate(s.at)}</td>
                    <td className="px-3 py-3">{s.primaryGap ? <Pill tone="rose">{gapName(s.trackId, s.primaryGap)}</Pill> : <span className="t-meta">{s.status === "active" ? "In progress" : "Not analyzed"}</span>}</td>
                    <td className="px-3 py-3 t-num">{s.readiness != null ? <span className="font-semibold">{s.readiness}<span className="text-ink-3">/10</span></span> : "–"}</td>
                    <td className="px-3 py-3 text-right">
                      <Link href={s.status === "active" ? `/interview/${s.id}` : `/report/${s.id}`} className="t-small text-ink-2 hover:text-ink">{s.status === "active" ? "Resume →" : "Report →"}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "lilac" | "sky" | "mint" | "peach" }) {
  return (
    <div className="rounded-card border border-rule bg-paper p-4 shadow-[var(--shadow)]">
      <div className="flex items-center gap-2">
        <span className={cx("size-2.5 rounded-full", { lilac: "bg-lilac", sky: "bg-sky", mint: "bg-mint", peach: "bg-peach" }[tone])} />
        <p className="t-eyebrow">{label}</p>
      </div>
      <p className="mt-2 text-[24px] font-semibold tracking-tight t-num">{value}</p>
    </div>
  );
}
