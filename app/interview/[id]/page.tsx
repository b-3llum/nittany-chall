import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { InterviewRoom } from "@/components/interview/interview-room";
import { getViewer } from "@/lib/identity";
import { questionCount, type InterviewMode } from "@/lib/interview/prompts";
import { loadSession } from "@/lib/interview/service";
import { voiceEnabled } from "@/lib/voice/elevenlabs";

export const metadata: Metadata = { title: "Mock interview" };

export default async function InterviewPage(props: PageProps<"/interview/[id]">) {
  const { id } = await props.params;
  const viewer = await getViewer();
  const loaded = await loadSession(viewer, id);
  if (!loaded) notFound();
  if (loaded.diagnosis) redirect(`/report/${id}`);

  const { session, turns, track } = loaded;
  return (
    <InterviewRoom
      sessionId={id}
      interviewer={track.interviewer}
      initial={turns.map((t) => ({ role: t.speaker, text: t.text }))}
      ended={session.status !== "active"}
      voiceAvailable={voiceEnabled()}
      questionCount={questionCount(track, session.mode as InterviewMode)}
    />
  );
}
