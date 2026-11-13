import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { JobForm } from "@/components/jobs/job-form";
import { PageHeader, Panel, Pill } from "@/components/ui";
import { getTrack } from "@/lib/content/tracks";
import { shortDate } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { loadJobs } from "@/lib/jobs";

export const metadata: Metadata = { title: "Job prep" };

export default async function JobsPage() {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in?next=/jobs");
  const jobs = await loadJobs(viewer.user.id);

  return (
    <>
      <PageHeader title="Job prep" description="Paste a posting you're applying to. You get a prep brief with research on the company and team, and a mock interview built from that job." />
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Panel title="Add a job posting">
            <JobForm />
          </Panel>
        </div>
        <div className="lg:col-span-5">
          <Panel title="Your postings" hint={jobs.length ? "Most recent first" : undefined}>
            {jobs.length ? (
              <ul className="stagger flex flex-col gap-2">
                {jobs.map((j) => (
                  <li key={j.id}>
                    <Link href={`/jobs/${j.id}`} className="press flex items-center gap-3 rounded-xl bg-paper-2 px-4 py-3 hover:bg-paper-3">
                      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-soft text-sky"><Icon name="briefcase" size={16} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium">{j.title}</span>
                        <span className="t-meta block truncate">{j.company} · {shortDate(j.createdAt)}</span>
                      </span>
                      {j.status === "researching" ? <Pill tone="sky">Researching</Pill> : <span className="t-meta">{getTrack(j.analysis.track)?.name.split(":")[0]}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-small text-ink-2">Nothing yet. Add the posting for an internship or job you&apos;re applying to, and practice for that exact interview.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
