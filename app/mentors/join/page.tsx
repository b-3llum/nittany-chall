import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { StepShell } from "@/components/onboarding/shell";
import { SubmitButton } from "@/components/submit-button";
import { getViewer } from "@/lib/identity";
import { answerStep } from "@/lib/onboarding/actions";
import { loadOnboarding } from "@/lib/onboarding/store";

export const metadata: Metadata = { title: "Become a mentor" };

/**
 * "Become a mentor" entry point. Rendering this page must never write anything: <Link> prefetches it,
 * and a GET that set role=mentor onboarded every visitor who merely saw the link as a mentor.
 * The role is only set when the person presses the button (a server action, never prefetched).
 */
export default async function MentorJoinPage() {
  const viewer = await getViewer();
  const rec = await loadOnboarding(viewer);
  if (rec.answers.role) redirect("/start");

  return (
    <StepShell
      progress={0}
      backHref="/"
      headline="Mentor a Penn State student"
      sub="Help a student close one specific gap before their interview."
      footer={
        <form action={answerStep}>
          <input type="hidden" name="step" value="role" />
          <input type="hidden" name="value" value="mentor" />
          <SubmitButton className="w-full">Continue as a mentor</SubmitButton>
        </form>
      }
    >
      <ul className="grid gap-2 sm:grid-cols-3" aria-label="What mentoring involves">
        {(
          [
            ["clock", "15 minutes a month", "1, 2 or 4 students. Pause anytime."],
            ["target", "One specific skill", "Students come with the exact gap they're working on."],
            ["shield", "You stay in control", "You accept each request. Your email is shared only then."],
          ] as const
        ).map(([icon, title, body]) => (
          <li key={title} className="rounded-2xl bg-paper-2 p-3.5">
            <Icon name={icon} size={16} className="text-accent" />
            <p className="mt-2 text-[14px] font-medium">{title}</p>
            <p className="t-meta mt-0.5">{body}</p>
          </li>
        ))}
      </ul>
    </StepShell>
  );
}
