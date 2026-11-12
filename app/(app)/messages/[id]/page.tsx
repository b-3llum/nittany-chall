import type { Metadata } from "next";
import { inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Composer } from "@/components/messages/composer";
import { Icon } from "@/components/icons";
import { LocalTime } from "@/components/local-time";
import { Avatar, Button, Pill, cx } from "@/components/ui";
import { TRACKS } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import { shortDate } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { loadThread, markThreadRead } from "@/lib/messages";
import { respondToRequest } from "@/lib/mentors/actions";

export const metadata: Metadata = { title: "Conversation" };

const gapLabel = (gap: string | null) => {
  if (!gap) return null;
  for (const t of TRACKS) if (t.gaps[gap]) return t.gaps[gap].concept_name;
  return null;
};

export default async function Thread(props: PageProps<"/messages/[id]">) {
  const { id } = await props.params;
  const viewer = await getViewer();
  if (!viewer.user) redirect(`/sign-in?next=/messages/${id}`);
  const me = viewer.user.id;
  const t = await loadThread(me, id);
  if (!t) notFound();
  await markThreadRead(me, id);

  const r = t.request;
  const iAmMentor = r.mentorId === me;
  const otherId = iAmMentor ? r.studentId : r.mentorId;
  const people = await db.select({ id: schema.user.id, name: schema.user.name, email: schema.user.email }).from(schema.user).where(inArray(schema.user.id, [r.studentId, r.mentorId]));
  const other = people.find((p) => p.id === otherId);
  const nameOf = (uid: string) => (uid === me ? "You" : other?.name ?? "Them");
  const gap = gapLabel(r.gapKey);

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-rule px-4 py-3 md:px-6">
        <Link href="/messages" className="press -ml-1 inline-flex size-9 items-center justify-center rounded-full hover:bg-paper-2 lg:hidden" aria-label="Back to messages"><Icon name="left" /></Link>
        <Avatar name={other?.name ?? "?"} size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium">{other?.name}</p>
          <p className="t-meta truncate">
            {r.status === "accepted" && other ? <a className="link" href={`mailto:${other.email}`}>{other.email}</a> : iAmMentor ? "Student" : "Mentor"}
            {gap ? ` · ${gap}` : ""}
          </p>
        </div>
        <Pill tone={r.status === "accepted" ? "mint" : r.status === "pending" ? "lemon" : "neutral"}>{r.status === "accepted" ? "Accepted" : r.status === "pending" ? "Pending" : "Closed"}</Pill>
        {!iAmMentor ? <Link href={`/u/${r.mentorId}`} className="hidden t-small text-ink-2 hover:text-ink sm:inline">Profile</Link> : null}
      </header>

      <ol className="scroll-quiet flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-5 md:px-6" aria-label="Messages">
        <li className="t-meta mx-auto rounded-full bg-paper-2 px-3 py-1">Request sent {shortDate(r.createdAt)}{gap ? ` · about ${gap}` : ""}</li>
        {t.messages.map((m) => {
          const mine = m.senderId === me;
          return (
            <li key={m.id} className={cx("flex max-w-[80%] flex-col gap-1", mine ? "items-end self-end" : "items-start self-start")}>
              <div className={cx("whitespace-pre-line break-words rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed", mine ? "rounded-br-md bg-ink text-paper" : "rounded-bl-md bg-paper-2")}>
                {m.body}
              </div>
              <span className="t-meta px-1">
                {nameOf(m.senderId)} · <LocalTime iso={m.createdAt.toISOString()} format="date-time" fallback={shortDate(m.createdAt)} />
              </span>
            </li>
          );
        })}
        {r.status === "pending" && !iAmMentor ? <li className="t-small mx-auto mt-2 text-center text-ink-2">Waiting for {other?.name.split(" ")[0]} to reply. You&apos;ll get an email.</li> : null}
        {r.status === "declined" ? <li className="t-small mx-auto mt-2 text-center text-ink-2">This request was declined. <Link className="link" href="/mentors">Other mentors know this area too.</Link></li> : null}
      </ol>

      {r.status === "pending" && iAmMentor ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-rule px-4 py-3 md:px-6">
          <p className="t-small flex-1 text-ink-2">Accepting shares your email and lets you both message here.</p>
          <form action={respondToRequest.bind(null, r.id, false)}><Button type="submit" size="sm" variant="secondary">Decline</Button></form>
          <form action={respondToRequest.bind(null, r.id, true)}><Button type="submit" size="sm">Accept</Button></form>
        </div>
      ) : r.status === "accepted" ? (
        <Composer requestId={r.id} placeholder={`Message ${other?.name.split(" ")[0] ?? ""}…`} />
      ) : null}
    </div>
  );
}
