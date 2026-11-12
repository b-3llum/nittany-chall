import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { ReportButton, RequestForm } from "@/components/mentors/request-form";
import { Avatar, Panel, Pill } from "@/components/ui";
import { TRACKS } from "@/lib/content/tracks";
import { plural } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { KIND_LABEL } from "@/lib/mentors/filters";
import { loadMentor } from "@/lib/mentors/repo";

export const metadata: Metadata = { title: "Mentor" };

export default async function MentorProfile(props: PageProps<"/u/[id]">) {
  const viewer = await getViewer();
  const { id } = await props.params;
  if (!viewer.user) redirect(`/sign-in?next=/u/${id}`);
  const { gap } = await props.searchParams;
  const found = await loadMentor(id);
  if (!found) {
    if (id === viewer.user.id)
      return (
        <div className="mx-auto max-w-md py-16 text-center">
          <h1 className="t-section">Your profile isn&apos;t public yet</h1>
          <p className="t-body mt-2 text-ink-2">It appears here once you&apos;re approved and not paused.</p>
        </div>
      );
    notFound();
  }
  const m = { ...found, full: found.loadThisMonth >= found.monthlyCap };

  const gapKey = typeof gap === "string" && m.expertise.some((e) => e.gapKey === gap) ? gap : m.expertise[0]?.gapKey;
  const label = (t: string, g: string) => TRACKS.find((x) => x.id === t)?.gaps[g]?.concept_name ?? g;
  const gapName = gapKey ? label(m.expertise.find((e) => e.gapKey === gapKey)!.trackId, gapKey) : undefined;
  const isStudent = viewer.user.role === "student";
  const left = Math.max(0, m.monthlyCap - m.loadThisMonth);

  return (
    <div className="grid gap-3 lg:grid-cols-12">
      <div className="flex flex-col gap-3 lg:col-span-8">
        <section className="overflow-hidden rounded-card border border-rule bg-paper shadow-[var(--shadow)]">
          <div className="h-24 bg-gradient-to-r from-lilac-soft via-sky-soft to-mint-soft" />
          <div className="px-5 pb-5">
            <div className="-mt-10 flex flex-wrap items-end justify-between gap-3">
              <span className="rounded-full ring-4 ring-paper"><Avatar name={m.name} size={80} /></span>
              <Pill tone="accent"><Icon name="check" size={11} />Verified {KIND_LABEL[m.kind].toLowerCase().replace(/s$/, "")}</Pill>
            </div>
            <h1 className="t-title break-anywhere mt-3">{m.name}</h1>
            <p className="t-body mt-1 text-ink-2">{m.title} · {m.company}</p>
            {m.psuProgram || m.gradYear ? <p className="t-meta mt-1">Penn State · {m.psuProgram ?? ""} {m.gradYear ?? ""}</p> : null}
            {m.bio ? <p className="t-body measure mt-5">{m.bio}</p> : null}
          </div>
        </section>
        <Panel title="Can help with">
          <div className="flex flex-wrap gap-2">
            {m.expertise.map((e) => <Pill key={`${e.trackId}:${e.gapKey}`} tone={e.gapKey === gapKey ? "mint" : "neutral"}>{label(e.trackId, e.gapKey)}</Pill>)}
          </div>
        </Panel>
        <div className="px-1"><ReportButton target={m.userId} /></div>
      </div>
      <aside className="lg:col-span-4">
        <div className="flex flex-col gap-3 lg:sticky lg:top-20">
          <Panel title="Ask for a 15-minute chat" hint={m.full ? "Fully booked this month" : `${plural(left, "spot")} left this month`}>
            <RequestForm
              mentorId={m.userId}
              mentorName={m.name.split(" ")[0]}
              gap={gapKey}
              gapName={gapName}
              disabled={!isStudent ? "Requests are for student accounts." : m.full ? "Try again next month, or pick another mentor." : undefined}
            />
          </Panel>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-card bg-mint-soft p-4"><p className="text-[12px] text-mint">Spots this month</p><p className="mt-1 text-[20px] font-semibold t-num">{left}/{m.monthlyCap}</p></div>
            <div className="rounded-card bg-sky-soft p-4"><p className="text-[12px] text-sky">Usually replies</p><p className="mt-1 text-[20px] font-semibold">{m.responseMinutesAvg == null ? "New" : m.responseMinutesAvg < 1440 ? "Within a day" : "In a few days"}</p></div>
          </div>
        </div>
      </aside>
    </div>
  );
}
