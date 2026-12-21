import type { Metadata } from "next";
import Link from "next/link";
import { TrendChart } from "@/components/charts";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Chips, Empty, LinkButton, PageHeader, Panel, Pill, cx, toneSoft } from "@/components/ui";
import { getTrack, TRACKS, type Track } from "@/lib/content/tracks";
import { isScored, plural, shortDate } from "@/lib/format";
import { interviewerLine } from "@/lib/content/interviewer";
import { getViewer } from "@/lib/identity";
import { loadActivity } from "@/lib/insights";
import { startFullInterview } from "@/lib/interview/actions";
import { loadOnboarding } from "@/lib/onboarding/store";

export const metadata: Metadata = { title: "Interviews" };

const RECENT = 5;

export default async function InterviewsPage(props: PageProps<"/interviews">) {
  const viewer = await getViewer();
  const sp = await props.searchParams;
  const [act, onboarding] = await Promise.all([loadActivity(viewer), loadOnboarding(viewer)]);
  const signedIn = !!viewer.user;

  // Your interviewer: the track you're working on (latest scored interview, else the one you picked at sign-up).
  const mine = getTrack(act.diagnosed.at(-1)?.trackId ?? onboarding.answers.trackId ?? "") ?? TRACKS[0];
  const others = TRACKS.filter((t) => t.id !== mine.id);

  // History filter: only tracks you've actually interviewed in.
  const usedTracks = TRACKS.filter((t) => act.sessions.some((s) => s.trackId === t.id));
  const filter = typeof sp.track === "string" && usedTracks.some((t) => t.id === sp.track) ? sp.track : "all";
  const sessions = [...act.sessions].reverse().filter((s) => filter === "all" || s.trackId === filter);
  // readiness numbers come from full interviews only (one scoring rule; minis are early reads)
  const diag = act.diagnosed.filter((d) => (filter === "all" || d.trackId === filter) && isScored(d.mode));
  const avg = diag.length ? diag.reduce((a, d) => a + d.readiness, 0) / diag.length : null;
  const best = diag.length ? Math.max(...diag.map((d) => d.readiness)) : null;
  const recent = sessions.slice(0, RECENT);
  const older = sessions.slice(RECENT);

  return (
    <>
      <PageHeader title="Interviews" description="Start a mock interview, then watch your readiness change over time." />

      {/* 1. Start: your interviewer first, everyone else one click away */}
      <section className="grid gap-3 lg:grid-cols-12">
        <Panel className="lg:col-span-7" title="Start an interview" hint="About 12 minutes · voice or text · scored the same way every time">
          <Interviewer track={mine} signedIn={signedIn} featured />
          <details className="group mt-3 rounded-xl border border-rule">
            <summary className="press flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 text-[14px] text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
              <span className="flex -space-x-2" aria-hidden>
                {others.map((t) => <span key={t.id} className="rounded-full ring-2 ring-paper"><Avatar name={t.interviewer.name} size={24} /></span>)}
              </span>
              <span className="flex-1">Other interviewers ({others.length})</span>
              <Icon name="down" size={14} className="text-ink-3 transition-transform duration-200 ease-[var(--ease-out)] group-open:rotate-180" />
            </summary>
            <ul className="enter-soft divide-y divide-rule px-2 pb-1">
              {others.map((t) => (
                <li key={t.id}><Interviewer track={t} signedIn={signedIn} /></li>
              ))}
            </ul>
          </details>
        </Panel>

        {/* 2. Progress */}
        <Panel className="lg:col-span-5" title="Your readiness" hint={filter === "all" ? "All interviews" : getTrack(filter)?.name}>
          <dl className="grid grid-cols-3 gap-2">
            <Stat label="Full interviews" value={String(diag.length)} />
            <Stat label="Average" value={avg != null ? `${avg.toFixed(1)}` : "–"} />
            <Stat label="Best" value={best != null ? `${best}` : "–"} />
          </dl>
          <div className="mt-3">
            <TrendChart
              points={diag.slice(-12).map((d) => ({ label: shortDate(d.at), value: d.readiness, note: `${getTrack(d.trackId)?.name} · ${d.mode}` }))}
              max={10}
              tone="lilac"
              height={150}
              empty={<p className="t-small py-8 text-center text-ink-2">Your first full interview starts this line.</p>}
            />
          </div>
        </Panel>
      </section>

      {/* 3. History: latest few, the rest folded */}
      <Panel
        className="mt-3"
        title="History"
        hint={plural(sessions.length, "interview")}
        action={
          usedTracks.length > 1 ? (
            <Chips active={filter} items={[{ key: "all", href: "/interviews", label: "All" }, ...usedTracks.map((t) => ({ key: t.id, href: `/interviews?track=${t.id}`, label: t.interviewer.name }))]} />
          ) : null
        }
        bodyClassName="px-2 pb-2"
      >
        {sessions.length === 0 ? (
          <div className="px-3 pb-3">
            <Empty title="No interviews yet" body={signedIn ? `Start with ${mine.interviewer.name} above. The first one takes about 12 minutes.` : "A 3-minute mini interview shows you where you stand."} action={signedIn ? undefined : <LinkButton href="/start" size="sm">Try a mini interview</LinkButton>} />
          </div>
        ) : (
          <>
            <HistoryList items={recent} />
            {older.length ? (
              <details className="group">
                <summary className="press mx-1 mt-1 flex cursor-pointer list-none items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13px] text-ink-2 hover:bg-paper-2 hover:text-ink [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">Show {plural(older.length, "older interview")}</span>
                  <span className="hidden group-open:inline">Hide older interviews</span>
                  <Icon name="down" size={14} className="transition-transform duration-200 ease-[var(--ease-out)] group-open:rotate-180" />
                </summary>
                <HistoryList items={older} />
              </details>
            ) : null}
          </>
        )}
      </Panel>
    </>
  );
}

function Interviewer({ track: t, signedIn, featured }: { track: Track; signedIn: boolean; featured?: boolean }) {
  const start = signedIn ? (
    <form action={startFullInterview.bind(null, t.id)}>
      <SubmitButton size="sm" variant={featured ? "primary" : "secondary"} pendingText="Setting up your interview">
        <Icon name="mic" size={14} />
        {featured ? `Start with ${t.interviewer.name}` : "Start"}
      </SubmitButton>
    </form>
  ) : (
    <LinkButton href="/start" size="sm" variant={featured ? "primary" : "secondary"}>Try it free</LinkButton>
  );

  if (!featured)
    return (
      <div className="flex items-center gap-3 px-2 py-3">
        <Avatar name={t.interviewer.name} size={36} tone="neutral" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium">{t.interviewer.name}<span className="font-normal text-ink-2">, AI interviewer</span></p>
          <p className="t-meta truncate">{t.role} interview</p>
        </div>
        {start}
      </div>
    );

  return (
    <div className={cx("rounded-xl p-4", toneSoft.lilac)}>
      <div className="flex items-start gap-3">
        <Avatar name={t.interviewer.name} size={44} tone="neutral" />
        <div className="min-w-0 flex-1 text-ink">
          <p className="text-[15px] font-semibold">{t.interviewer.name}</p>
          <p className="text-[13px] text-ink-2">{interviewerLine(t.interviewer)}</p>
        </div>
        <Pill tone="neutral" className="bg-paper/70">Your track</Pill>
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{t.interviewer.style}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {start}
        <span className="t-meta text-ink-2">{t.role} · {plural(t.interview_questions, "technical question")}</span>
      </div>
    </div>
  );
}

type Row = Awaited<ReturnType<typeof loadActivity>>["sessions"][number];

function HistoryList({ items }: { items: Row[] }) {
  return (
    <ul className="divide-y divide-rule">
      {items.map((s) => {
        const t = getTrack(s.trackId);
        const href = s.status === "active" ? `/interview/${s.id}` : `/report/${s.id}`;
        return (
          <li key={s.id}>
            <Link href={href} className="press flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-paper-2">
              <Avatar name={t?.interviewer.name ?? "?"} size={34} tone={s.mode === "full" ? "lilac" : "sky"} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium">
                  {t?.interviewer.name ?? s.trackId} · {s.mode === "mini" ? "mini" : "full"} interview
                </p>
                <p className="t-meta truncate">
                  {shortDate(s.at)} · {s.status === "active" ? "in progress" : s.primaryGap ? `#1 gap: ${s.gapLabel}` : "not analyzed yet"}
                </p>
              </div>
              {s.status === "active" ? (
                <Pill tone="lemon">Resume</Pill>
              ) : s.readiness != null && !isScored(s.mode) ? (
                <Pill>Early read</Pill>
              ) : s.readiness != null ? (
                <Pill tone={s.readiness >= 7 ? "mint" : s.readiness >= 5 ? "sky" : "rose"} className="t-num">{s.readiness}/10</Pill>
              ) : null}
              <Icon name="right" size={16} className="shrink-0 text-ink-3" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-paper-2 px-3 py-2.5">
      <dt className="t-eyebrow">{label}</dt>
      <dd className="t-num mt-0.5 text-[20px] font-semibold tracking-tight">{value}</dd>
    </div>
  );
}
