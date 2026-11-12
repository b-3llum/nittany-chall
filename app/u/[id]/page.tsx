import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ReportButton, RequestForm } from "@/components/mentors/request-form";
import { SiteHeader } from "@/components/site-header";
import { Pill } from "@/components/ui";
import { TRACKS } from "@/lib/content/tracks";
import { getViewer } from "@/lib/identity";
import { plural } from "@/lib/format";
import { KIND_LABEL } from "@/lib/mentors/filters";
import { loadMentor } from "@/lib/mentors/repo";

export const metadata: Metadata = { title: "Mentor" };

export default async function MentorProfile(props: PageProps<"/u/[id]">) {
  const viewer = await getViewer();
  const { id } = await props.params;
  if (!viewer.user) redirect(`/sign-in?next=/u/${id}`);
  const { gap } = await props.searchParams;
  const found = await loadMentor(id);
  if (!found) notFound();
  const m = { ...found, full: found.loadThisMonth >= found.monthlyCap };

  const gapKey = typeof gap === "string" && m.expertise.some((e) => e.gapKey === gap) ? gap : m.expertise[0]?.gapKey;
  const label = (t: string, g: string) => TRACKS.find((x) => x.id === t)?.gaps[g]?.concept_name ?? g;
  const gapName = gapKey ? label(m.expertise.find((e) => e.gapKey === gapKey)!.trackId, gapKey) : undefined;
  const isStudent = viewer.user.role === "student";

  return (
    <>
      <SiteHeader right={<Link href="/mentors" className="text-ink-2 hover:text-ink">All mentors</Link>} />
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-10 px-4 pb-20 md:grid-cols-[1fr_380px] md:px-6">
        <section>
          <Pill tone="accent">✓ Verified {KIND_LABEL[m.kind].toLowerCase().replace(/s$/, "")}</Pill>
          <h1 className="t-title break-anywhere mt-4">{m.name}</h1>
          <p className="t-body mt-2 text-ink-2">{m.title} · {m.company}</p>
          {m.psuProgram || m.gradYear ? <p className="t-meta mt-1">Penn State · {m.psuProgram ?? ""} {m.gradYear ?? ""}</p> : null}
          {m.bio ? <p className="t-body measure mt-6">{m.bio}</p> : null}
          <h2 className="t-label mt-8">Can help with</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {m.expertise.map((e) => <Pill key={`${e.trackId}:${e.gapKey}`} tone={e.gapKey === gapKey ? "good" : "neutral"}>{label(e.trackId, e.gapKey)}</Pill>)}
          </div>
          <div className="mt-10"><ReportButton target={m.userId} /></div>
        </section>
        <aside className="rounded-card border border-rule p-5 md:sticky md:top-6 md:self-start">
          <p className="t-card">Ask for a 15-minute chat</p>
          <p className="t-meta mt-1">{m.full ? "Fully booked this month" : `${plural(m.monthlyCap - m.loadThisMonth, "spot")} left this month`}</p>
          <div className="mt-5">
            <RequestForm
              mentorId={m.userId}
              mentorName={m.name.split(" ")[0]}
              gap={gapKey}
              gapName={gapName}
              disabled={!isStudent ? "Requests are for student accounts." : m.full ? "Try again next month, or pick another mentor." : undefined}
            />
          </div>
        </aside>
      </main>
    </>
  );
}
