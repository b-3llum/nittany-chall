"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/lib/db";
import { track } from "@/lib/events";
import { getViewer } from "@/lib/identity";
import { analyzePosting, loadJob, refineAnalysis, researchJob } from "@/lib/jobs";
import { limit } from "@/lib/rate-limit";
import { createSession } from "@/lib/interview/service";

const { jobTargets: J } = schema;
const newId = () => crypto.randomUUID().replaceAll("-", "");

export type JobState = { error?: string } | undefined;

/**
 * Runs after the page is shown; the brief page polls until it's ready. Two things happen side by side: web research on
 * the company, and a cheap multi-agent second read of the posting (lib/jobs.ts refineAnalysis) that replaces the
 * first analysis when it succeeds.
 */
function startResearch(id: string, job: Parameters<typeof researchJob>[0] & { posting: string }) {
  void (async () => {
    const [brief, refined] = await Promise.allSettled([
      researchJob(job),
      refineAnalysis(job.posting, { title: job.title, company: job.company }, job.analysis),
    ]);
    if (refined.status === "rejected") console.warn("[jobs] refine skipped:", String(refined.reason?.message ?? refined.reason).slice(0, 120));
    const analysis = refined.status === "fulfilled" && refined.value ? { analysis: refined.value } : {};
    if (brief.status === "fulfilled") await db.update(J).set({ brief: brief.value, status: "ready", ...analysis }).where(eq(J.id, id));
    else {
      console.error("[jobs] research failed", brief.reason);
      await db.update(J).set({ status: "failed", ...analysis }).where(eq(J.id, id));
    }
  })().catch((e) => console.error("[jobs] background work failed", e));
}

export async function addJob(_: JobState, fd: FormData): Promise<JobState> {
  const viewer = await getViewer();
  if (!viewer.user) return { error: "Please sign in to save job postings." };
  if (!(await limit("job", viewer.user.id, 8, 40))) return { error: "That's a lot of postings this hour. Try again a bit later." };
  const posting = String(fd.get("posting") ?? "").replace(/\u0000/g, "").trim().slice(0, 20_000);
  const title = String(fd.get("title") ?? "").trim().slice(0, 200);
  const company = String(fd.get("company") ?? "").trim().slice(0, 200);
  const rawUrl = String(fd.get("url") ?? "").trim();
  let url: string | null = null;
  if (rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("bad");
      url = u.toString().slice(0, 500);
    } catch {
      return { error: "That link doesn't look like a web address. You can leave it empty." };
    }
  }
  if (posting.length < 200) return { error: "Paste the full job description (at least a paragraph), so we can tailor the interview." };

  const id = newId();
  try {
    const a = await analyzePosting(posting, { title, company });
    await db.insert(J).values({ id, userId: viewer.user.id, title: a.title, company: a.company, url, posting, analysis: a.analysis, status: "researching" });
    startResearch(id, { title: a.title, company: a.company, url, analysis: a.analysis, posting });
    await track(viewer, "job_added", { track: a.analysis.track });
  } catch (e) {
    console.error("[jobs]", e);
    return { error: "Our AI is busy for a moment. Please try again in a minute." };
  }
  redirect(`/jobs/${id}`);
}

export async function retryResearch(id: string) {
  const viewer = await getViewer();
  if (!viewer.user) return;
  if (!(await limit("research", viewer.user.id, 6, 30))) return;
  const job = await loadJob(viewer.user.id, id);
  if (!job) return;
  // claim the job atomically, so concurrent retries can't each start a (paid) research run
  const [res] = await db.update(J).set({ status: "researching" }).where(and(eq(J.id, id), eq(J.userId, viewer.user.id), ne(J.status, "researching")));
  if (!res.affectedRows) return;
  startResearch(id, job);
  revalidatePath(`/jobs/${id}`);
}

export async function deleteJob(id: string) {
  const viewer = await getViewer();
  if (!viewer.user) return;
  await db.delete(J).where(and(eq(J.id, id), eq(J.userId, viewer.user.id)));
  redirect("/jobs");
}

/** A full mock interview modeled on this posting. */
export async function practiceJob(id: string) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in");
  const job = await loadJob(viewer.user.id, id);
  if (!job) redirect("/jobs");
  if (!(await limit("interview", viewer.user.id, 20, 100))) redirect(`/jobs/${id}?slow=1`);
  const sessionId = await createSession(viewer, job.analysis.track, "full", { jobId: job.id });
  await track(viewer, "interview_started", { track: job.analysis.track, mode: "full", job: true });
  redirect(`/interview/${sessionId}`);
}
