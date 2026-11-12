import { eq } from "drizzle-orm";
import Link from "next/link";
import { Ring } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Avatar, Button, Card, Empty, LinkButton, PageHeader, Panel, Pill, cx, toneSoft } from "@/components/ui";
import { TRACKS } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import { plural, shortDate } from "@/lib/format";
import type { Viewer } from "@/lib/identity";
import { respondToRequest } from "@/lib/mentors/actions";
import { monthStart } from "@/lib/mentors/repo";
import { mentorInbox, mentorStatus } from "@/lib/network";
import { setMentorCap } from "@/lib/profiles/actions";

const gapLabel = (gap: string | null) => {
  if (!gap) return null;
  for (const t of TRACKS) if (t.gaps[gap]) return t.gaps[gap].concept_name;
  return gap;
};

function minutesLabel(m: number | null | undefined) {
  if (m == null) return "No replies yet";
  if (m < 60) return `${m} min`;
  if (m < 60 * 48) return `${Math.round(m / 60)} h`;
  return `${Math.round(m / 1440)} days`;
}

export async function MentorHome({ viewer }: { viewer: Viewer }) {
  const me = viewer.user!;
  const [status, inbox, [mp], expertise] = await Promise.all([
    mentorStatus(me.id),
    mentorInbox(me.id),
    db.select().from(schema.mentorProfiles).where(eq(schema.mentorProfiles.userId, me.id)).limit(1),
    db.select().from(schema.mentorExpertise).where(eq(schema.mentorExpertise.userId, me.id)),
  ]);
  if (!status)
    return (
      <PageHeader title="Finish your mentor profile" description="A few more details and students can find you." actions={<LinkButton href="/start">Continue setup</LinkButton>} />
    );

  const pending = inbox.filter((r) => r.status === "pending");
  const accepted = inbox.filter((r) => r.status === "accepted");
  const thisMonth = inbox.filter((r) => r.createdAt >= monthStart() && (r.status === "pending" || r.status === "accepted")).length;

  return (
    <>
      <PageHeader
        title={`Hi ${me.name.split(" ")[0]}.`}
        description="Students who found you through their gap report. Fifteen minutes from you can change how their next interview goes."
        actions={<LinkButton href={`/u/${me.id}`} variant="secondary"><Icon name="cap" size={16} />View my profile</LinkButton>}
      />

      {!status.approvedAt ? (
        <Card className="mb-6 border-transparent bg-lemon-soft">
          <p className="t-card">We&apos;re reviewing your profile</p>
          <p className="t-small mt-1 text-ink-2">We verify every mentor to keep students safe. You&apos;ll get an email when you&apos;re approved, usually within 2 days.</p>
        </Card>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Waiting for you" value={plural(pending.length, "request")} icon="inbox" tone="lemon" />
        <Card className="flex items-center gap-4 p-4">
          <Ring value={thisMonth} max={Math.max(1, status.cap)} size={64} stroke={7} tone="mint" label="Monthly capacity">
            <span className="text-[13px] font-semibold t-num">{thisMonth}/{status.cap}</span>
          </Ring>
          <div>
            <p className="t-eyebrow">This month</p>
            <p className="mt-1 text-[18px] font-semibold">{status.cap === 0 ? "Paused" : `${Math.max(0, status.cap - thisMonth)} spots left`}</p>
          </div>
        </Card>
        <Stat label="Average reply time" value={minutesLabel(mp?.responseMinutesAvg)} icon="clock" tone="sky" />
        <Stat label="Students helped" value={String(accepted.length)} icon="mentors" tone="lilac" />
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-12">
        <Panel className="lg:col-span-8" title={`Requests${pending.length ? ` (${pending.length})` : ""}`} hint="Accepting shares your email and opens a conversation.">
          {pending.length === 0 ? (
            <Empty icon={<Icon name="inbox" size={28} />} title="No new requests" body="We'll email you the moment a student asks." />
          ) : (
            <ul className="flex flex-col gap-3">
              {pending.map((r) => (
                <li key={r.id} className="rounded-xl border border-rule p-4">
                  <div className="flex items-start gap-3">
                    <Avatar name={r.studentName} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-medium">{r.studentName}</p>
                      <p className="t-meta">{r.program ?? "Penn State student"} · {shortDate(r.createdAt)}</p>
                    </div>
                    {r.gapKey ? <Pill tone="lilac">{gapLabel(r.gapKey)}</Pill> : null}
                  </div>
                  <p className="t-small mt-3 whitespace-pre-line">{r.message}</p>
                  <div className="mt-4 flex gap-2">
                    <form action={respondToRequest.bind(null, r.id, true)}><Button type="submit" size="sm">Accept</Button></form>
                    <form action={respondToRequest.bind(null, r.id, false)}><Button type="submit" size="sm" variant="secondary">Decline</Button></form>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {accepted.length ? (
            <>
              <h3 className="t-label mt-6">Accepted</h3>
              <ul className="mt-2 divide-y divide-rule">
                {accepted.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                    <Avatar name={r.studentName} size={30} />
                    <span className="flex-1 text-[14px]">{r.studentName}</span>
                    <a className="link t-meta break-anywhere" href={`mailto:${r.studentEmail}`}>{r.studentEmail}</a>
                    <LinkButton href={`/messages/${r.id}`} size="sm" variant="secondary"><Icon name="messages" size={14} />Message</LinkButton>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Panel>

        <div className="flex flex-col gap-3 lg:col-span-4">
          {status.approvedAt ? (
            <Panel title="Availability" hint="We never send more than this.">
              <p className="t-small text-ink-2">
                {status.cap === 0 ? "You're paused. Students can't find or message you until you resume." : `Up to ${plural(status.cap, "student")} a month. We never send more than that.`}
              </p>
              <form action={setMentorCap} className="mt-4 flex flex-wrap gap-2">
                {[1, 2, 4].map((n) => (
                  <Button key={n} type="submit" size="sm" name="cap" value={n} variant={status.cap === n ? "primary" : "secondary"} aria-pressed={status.cap === n}>
                    {n} / month
                  </Button>
                ))}
                <Button type="submit" size="sm" name="cap" value={0} variant={status.cap === 0 ? "primary" : "ghost"} aria-pressed={status.cap === 0}>
                  {status.cap === 0 ? "Paused" : "Pause"}
                </Button>
              </form>
            </Panel>
          ) : null}
          <Panel title="You help with" action={<Link href="/start" className="t-small text-ink-2 hover:text-ink">Edit</Link>}>
            <div className="flex flex-wrap gap-1.5">
              {expertise.length ? expertise.map((e) => <Pill key={e.gapKey} tone="sky">{gapLabel(e.gapKey)}</Pill>) : <p className="t-small text-ink-2">No skills picked yet.</p>}
            </div>
          </Panel>
          <section className="rounded-card bg-mint-soft p-5">
            <p className="flex items-center gap-1.5 text-[12px] font-medium text-mint"><Icon name="sparkles" size={14} />What helps most</p>
            <ul className="t-small mt-2 flex list-disc flex-col gap-1.5 pl-4 text-ink-2">
              <li>Ask them to walk you through their gap report first.</li>
              <li>Share one story of when you got that question wrong.</li>
              <li>End with one thing to practice this week.</li>
            </ul>
          </section>
        </div>
      </section>
    </>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: string; icon: "inbox" | "clock" | "mentors"; tone: "lemon" | "sky" | "lilac" }) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <span className={cx("inline-flex size-16 shrink-0 items-center justify-center rounded-full", toneSoft[tone])}><Icon name={icon} size={24} /></span>
      <div className="min-w-0">
        <p className="t-eyebrow">{label}</p>
        <p className="mt-1 truncate text-[18px] font-semibold">{value}</p>
      </div>
    </Card>
  );
}
