import type { Metadata } from "next";
import { inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ThreadView } from "@/components/messages/thread-view";
import { Icon } from "@/components/icons";
import { Avatar, Pill } from "@/components/ui";
import { TRACKS } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import { shortDate } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { loadThread } from "@/lib/messages";
import { SubmitButton } from "@/components/submit-button";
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
  // read receipts come from the page while it's visible (ThreadView), not from rendering, which prefetches can trigger

  const r = t.request;
  const iAmMentor = r.mentorId === me;
  const otherId = iAmMentor ? r.studentId : r.mentorId;
  const people = await db.select({ id: schema.user.id, name: schema.user.name, email: schema.user.email }).from(schema.user).where(inArray(schema.user.id, [r.studentId, r.mentorId]));
  const other = people.find((p) => p.id === otherId);
  const gap = gapLabel(r.gapKey);

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-rule px-4 py-3 md:px-6">
        <Link href="/messages" className="press hit -ml-1 inline-flex size-9 items-center justify-center rounded-full hover:bg-paper-2 lg:hidden" aria-label="Back to messages"><Icon name="left" /></Link>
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

      <ThreadView
        key={r.id}
        requestId={r.id}
        me={me}
        otherName={other?.name ?? "Them"}
        intro={<>Request sent {shortDate(r.createdAt)}{gap ? ` · about ${gap}` : ""}</>}
        initial={t.messages.map((m) => ({ id: m.id, senderId: m.senderId, body: m.body, at: m.createdAt.toISOString(), read: "readAt" in m && !!m.readAt }))}
        canSend={r.status === "accepted"}
        footerNote={
          r.status === "pending" && !iAmMentor ? (
            <>Waiting for {other?.name.split(" ")[0]} to reply. You&apos;ll be notified here and by email.</>
          ) : r.status === "declined" ? (
            <>This request was declined. <Link className="link" href="/mentors">Other mentors know this area too.</Link></>
          ) : null
        }
      />

      {r.status === "pending" && iAmMentor ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-rule px-4 py-3 md:px-6">
          <p className="t-small flex-1 text-ink-2">Accepting shares your email and lets you both message here.</p>
          <form action={respondToRequest.bind(null, r.id, false)}><SubmitButton size="sm" variant="secondary">Decline</SubmitButton></form>
          <form action={respondToRequest.bind(null, r.id, true)}><SubmitButton size="sm">Accept</SubmitButton></form>
        </div>
      ) : null}
    </div>
  );
}
