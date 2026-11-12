import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Button, Card, LinkButton, Pill } from "@/components/ui";
import { getTrack, TRACKS } from "@/lib/content/tracks";
import { getViewer, type Viewer } from "@/lib/identity";
import { newDrill, startFullInterview } from "@/lib/interview/actions";
import { respondToRequest } from "@/lib/mentors/actions";
import { mentorInbox, mentorStatus, sharedGapStats, studentRequests } from "@/lib/network";
import { loadOnboarding } from "@/lib/onboarding/store";
import { gapProgress, latestGap, sessionHistory } from "@/lib/progress";
import { isAdmin } from "@/lib/admin";
import { setMentorCap } from "@/lib/profiles/actions";
import { plural, shortDate } from "@/lib/format";

export const metadata: Metadata = { title: "Home" };

const PLAN: Record<string, string> = {
  two_weeks: "Your interview is within 2 weeks. Aim for a full mock interview and two drills this week.",
  semester: "Your interview is this semester. One mock interview a week will get you there.",
  later: "You have time. Steady weekly practice beats a last-minute cram.",
  none: "No interview yet? Perfect time to find and close your gaps before one shows up.",
};

const gapLabel = (trackId: string, gap: string | null) => (gap ? getTrack(trackId)?.gaps[gap]?.concept_name ?? gap : null);

export default async function Home() {
  const viewer = await getViewer();
  const nav = (
    <>
      {viewer.user ? <Link href="/mentors" className="text-ink-2 hover:text-ink">Mentors</Link> : null}
      {viewer.user && (await isAdmin(viewer)) ? <Link href="/admin" className="text-ink-2 hover:text-ink">Admin</Link> : null}
      {viewer.user ? <Link href="/settings" className="text-ink-2 hover:text-ink">Settings</Link> : null}
      {viewer.user ? <SignOutButton /> : <Link href="/sign-in" className="text-ink-2 hover:text-ink">Sign in</Link>}
    </>
  );
  const role = viewer.user?.role ?? "student";

  return (
    <>
      <SiteHeader right={nav} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 md:px-6">
        {role === "mentor" ? <MentorHome viewer={viewer} /> : role === "faculty" ? <FacultyHome /> : <StudentHome viewer={viewer} />}
      </main>
    </>
  );
}

async function StudentHome({ viewer }: { viewer: Viewer }) {
  const [onboarding, history, progress, gap] = await Promise.all([
    loadOnboarding(viewer),
    sessionHistory(viewer),
    gapProgress(viewer),
    latestGap(viewer),
  ]);
  const a = onboarding.answers;
  const trackId = a.trackId ?? TRACKS[0].id;
  const track = getTrack(trackId) ?? TRACKS[0];
  const requests = viewer.user ? await studentRequests(viewer.user.id) : [];
  const firstName = viewer.user?.name.split(" ")[0];

  return (
    <>
      <h1 className="t-title">{firstName ? `Welcome back, ${firstName}.` : "Welcome."}</h1>
      <p className="t-body measure mt-3 text-ink-2">{PLAN[a.timeline ?? "none"]}</p>

      {!viewer.user ? (
        <Card className="mt-8 border-transparent bg-warn-soft">
          <p className="t-card">Your progress isn&apos;t saved yet</p>
          <p className="t-body mt-2">Create a free account to keep your report, unlock hands-on exercises and meet mentors.</p>
          <LinkButton href="/start" className="mt-4">Save my progress</LinkButton>
        </Card>
      ) : null}

      <section className="mt-10 grid gap-3 md:grid-cols-3">
        <Card className="flex flex-col">
          <p className="t-label">Full mock interview</p>
          <p className="t-small mt-2 flex-1 text-ink-2">{track.interview_questions} questions with {track.interviewer.name}, about 12 minutes.</p>
          {viewer.user ? (
            <form action={startFullInterview.bind(null, track.id)} className="mt-4">
              <Button type="submit" className="w-full">Start</Button>
            </form>
          ) : (
            <LinkButton href="/start" className="mt-4">Start</LinkButton>
          )}
        </Card>
        <Card className="flex flex-col">
          <p className="t-label">Practice your gap</p>
          <p className="t-small mt-2 flex-1 text-ink-2">
            {gap ? <>A fresh drill on <strong className="font-medium">{gapLabel(gap.trackId, gap.gap)}</strong>.</> : "Do an interview first so we know what to drill."}
          </p>
          {gap && viewer.user ? (
            <form action={newDrill.bind(null, gap.trackId, gap.gap)} className="mt-4">
              <Button type="submit" variant="secondary" className="w-full">New drill</Button>
            </form>
          ) : null}
        </Card>
        <Card className="flex flex-col">
          <p className="t-label">Talk to a mentor</p>
          <p className="t-small mt-2 flex-1 text-ink-2">Penn State alumni who know exactly what you&apos;re stuck on.</p>
          <LinkButton href="/mentors" variant="secondary" className="mt-4">Find mentors</LinkButton>
        </Card>
      </section>

      {progress.length ? (
        <section className="mt-12">
          <h2 className="t-section">Your progress</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {progress.map((p) => (
              <li key={`${p.trackId}:${p.gap}`}>
                <Card>
                  <p className="t-card !text-base">{gapLabel(p.trackId, p.gap)}</p>
                  <p className="t-title t-num mt-2">
                    {p.first} <span className="text-ink-2">→</span> {p.best}
                    <span className="t-section text-ink-2">/10</span>
                  </p>
                  <p className="t-meta mt-1">{plural(p.count, "attempt")} · first score → best score</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {requests.length ? (
        <section className="mt-12">
          <h2 className="t-section">Mentor requests</h2>
          <ul className="mt-5 flex flex-col gap-3">
            {requests.map((r) => (
              <li key={r.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="t-card !text-base">{r.mentorName}</p>
                    <p className="t-meta">{r.title} · {r.company}</p>
                    {r.status === "accepted" ? (
                      <p className="t-small mt-2">
                        Reach them at <a className="link break-anywhere" href={`mailto:${r.mentorEmail}`}>{r.mentorEmail}</a>
                        {r.linkedin ? <> or <a className="link" href={r.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a></> : null}
                      </p>
                    ) : null}
                  </div>
                  <Pill tone={r.status === "accepted" ? "good" : r.status === "pending" ? "warn" : "neutral"}>{r.status}</Pill>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {history.length ? (
        <section className="mt-12">
          <h2 className="t-section">Interviews</h2>
          <ul className="mt-5 divide-y divide-rule border-y border-rule">
            {history.map((s) => (
              <li key={s.id}>
                <Link href={s.status === "active" ? `/interview/${s.id}` : `/report/${s.id}`} className="flex items-center justify-between gap-4 py-4 hover:bg-paper-2">
                  <div>
                    <p className="t-body">{getTrack(s.trackId)?.role ?? s.trackId} · {s.mode === "mini" ? "mini" : "full"}</p>
                    <p className="t-meta">{shortDate(s.startedAt)} ·{s.status === "active" ? "in progress" : gapLabel(s.trackId, s.primaryGap) ?? "not analyzed yet"}</p>
                  </div>
                  <p className="t-card t-num">{s.readiness != null ? `${s.readiness}/10` : "→"}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

async function MentorHome({ viewer }: { viewer: Viewer }) {
  const me = viewer.user!;
  const [status, inbox] = await Promise.all([mentorStatus(me.id), mentorInbox(me.id)]);
  if (!status) return (
    <>
      <h1 className="t-title">Finish your mentor profile</h1>
      <LinkButton href="/start" className="mt-6">Continue setup</LinkButton>
    </>
  );
  const pending = inbox.filter((r) => r.status === "pending");
  const accepted = inbox.filter((r) => r.status === "accepted");
  return (
    <>
      <h1 className="t-title">Hi {me.name.split(" ")[0]}.</h1>
      {!status.approvedAt ? (
        <Card className="mt-8 border-transparent bg-warn-soft">
          <p className="t-card">We&apos;re reviewing your profile</p>
          <p className="t-body mt-2">We verify every mentor to keep students safe. You&apos;ll get an email when you&apos;re approved, usually within 2 days.</p>
        </Card>
      ) : (
        <Card className="mt-8">
          <p className="t-label">Availability</p>
          <p className="t-body mt-1 text-ink-2">
            {status.cap === 0
              ? "You're paused. Students can't find or message you until you resume."
              : `Up to ${plural(status.cap, "student")} a month. We never send more than that.`}
          </p>
          <form action={setMentorCap} className="mt-4 flex flex-wrap gap-2">
            {[1, 2, 4].map((n) => (
              <Button key={n} type="submit" name="cap" value={n} variant={status.cap === n ? "primary" : "secondary"} aria-pressed={status.cap === n}>
                {n} / month
              </Button>
            ))}
            <Button type="submit" name="cap" value={0} variant={status.cap === 0 ? "primary" : "ghost"} aria-pressed={status.cap === 0}>
              {status.cap === 0 ? "Paused" : "Pause"}
            </Button>
          </form>
        </Card>
      )}
      <section className="mt-10">
        <h2 className="t-section">Requests {pending.length ? `(${pending.length})` : ""}</h2>
        {pending.length === 0 ? <p className="t-body mt-4 text-ink-2">No new requests.</p> : null}
        <ul className="mt-5 flex flex-col gap-3">
          {pending.map((r) => (
            <li key={r.id}>
              <Card>
                <p className="t-card !text-base">{r.studentName}</p>
                <p className="t-meta">{r.program ?? "Penn State student"}{r.gapKey ? ` · wants help with ${gapLabel(TRACKS.find((t) => r.gapKey! in t.gaps)?.id ?? "", r.gapKey)}` : ""}</p>
                <p className="t-body mt-3 whitespace-pre-line">{r.message}</p>
                <div className="mt-4 flex gap-2">
                  <form action={respondToRequest.bind(null, r.id, true)}><Button type="submit">Accept</Button></form>
                  <form action={respondToRequest.bind(null, r.id, false)}><Button type="submit" variant="secondary">Decline</Button></form>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>
      {accepted.length ? (
        <section className="mt-12">
          <h2 className="t-section">Accepted</h2>
          <ul className="mt-5 divide-y divide-rule border-y border-rule">
            {accepted.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-4">
                <p className="t-body">{r.studentName}</p>
                <a className="link t-small break-anywhere" href={`mailto:${r.studentEmail}`}>{r.studentEmail}</a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

async function FacultyHome() {
  const stats = await sharedGapStats();
  return (
    <>
      <h1 className="t-title">Where students get stuck</h1>
      <p className="t-body measure mt-3 text-ink-2">
        Aggregated from {plural(stats.students, "student")} who chose to share their results. No individual data is shown.
      </p>
      {stats.rows.length === 0 ? (
        <p className="t-body mt-8 text-ink-2">Not enough shared data yet.</p>
      ) : (
        <ul className="mt-8 divide-y divide-rule border-y border-rule">
          {stats.rows.map((r) => (
            <li key={`${r.trackId}:${r.gap}`} className="flex items-center justify-between py-4">
              <div>
                <p className="t-body">{gapLabel(r.trackId, r.gap)}</p>
                <p className="t-meta">{getTrack(r.trackId)?.name}</p>
              </div>
              <p className="t-card t-num shrink-0">{plural(r.n, "student")}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
