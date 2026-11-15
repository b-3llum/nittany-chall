import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { InterviewRoom } from "@/components/interview/interview-room";
import { getViewer } from "@/lib/identity";
import { cleanTags, questionCount, type InterviewMode } from "@/lib/interview/prompts";
import { loadSession, planOf } from "@/lib/interview/service";
import { postingTopics, questionIn } from "@/lib/interview/flow";
import { voiceEnabled } from "@/lib/voice/elevenlabs";
import { PROSE_TRACKS } from "@/lib/content/tracks";
import { loadOnboarding } from "@/lib/onboarding/store";
import { loadJob } from "@/lib/jobs";

export const metadata: Metadata = { title: "Mock interview" };

export default async function InterviewPage(props: PageProps<"/interview/[id]">) {
  const { id } = await props.params;
  const viewer = await getViewer();
  const loaded = await loadSession(viewer, id);
  if (!loaded) notFound();
  if (loaded.diagnosis) redirect(`/report/${id}`);

  const { session, turns, track } = loaded;
  const mode = session.mode as InterviewMode;
  const plan = planOf(session);
  const topics = postingTopics(session.settings?.custom);
  const name = (gap?: string) => (gap ? (topics[gap] ?? track.gaps[gap]?.concept_name ?? "") : "");

  const opened = turns.filter((t) => t.speaker === "interviewer" && t.meta?.q);
  const last = opened.at(-1)?.meta;
  const lastQ = last?.qid ? (questionIn(track.id, last.qid) ?? plan[(last.q ?? 0) - 1]) : last?.q ? plan[last.q - 1] : undefined;
  // v3: which part of the interview we're in (warm-up, background, technical, close)
  // a job interview names its posting in the lobby (the title is only copied onto the session once it starts)
  const jobId = session.settings?.jobId;
  const saved = !session.settings?.job && jobId && viewer.user ? await loadJob(viewer.user.id, jobId) : null;
  const job = session.settings?.job ?? (saved ? { title: saved.title, company: saved.company } : null);
  const stage = [...turns].reverse().find((t) => t.speaker === "interviewer" && t.meta?.opens)?.meta?.stage ?? null;
  // internship or full-time: chosen before, else an internship posting, else what they told us they're looking for
  const goal = (await loadOnboarding(viewer)).answers.goal;
  const style = session.settings?.style ?? (saved ? (/intern/i.test(saved.analysis.level) ? "internship" : "standard") : goal === "internship" ? "internship" : "standard");

  return (
    <InterviewRoom
      sessionId={id}
      interviewer={track.interviewer}
      trackName={track.name}
      mini={mode === "mini"}
      initial={turns.map((t) => ({
        role: t.speaker,
        text: cleanTags(t.text),
        q: t.speaker === "interviewer" ? t.meta?.q : undefined,
        voice: t.viaVoice,
      }))}
      ended={session.status !== "active"}
      voiceAvailable={voiceEnabled()}
      settings={{
        length: questionCount(track, mode, session.settings),
        level: session.settings?.level ?? 2,
        focus: session.settings?.focus ?? null,
        style,
      }}
      gaps={Object.entries(track.gaps).map(([key, g]) => ({ key, name: g.concept_name }))}
      codeFriendly={!PROSE_TRACKS.has(track.id)}
      current={last?.q ? { n: last.q, gapName: name(last.gap), artifact: lastQ?.artifact } : null}
      asked={opened.map((t) => ({ n: t.meta!.q!, gapName: name(t.meta!.gap) }))}
      stage={stage}
      job={job}
    />
  );
}
