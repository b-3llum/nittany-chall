import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { AvailabilityForm, ExpertiseForm, FacultyForm, MentorProfileForm } from "@/components/onboarding/forms";
import { OptionList, StepShell } from "@/components/onboarding/shell";
import { Icon } from "@/components/icons";
import { TRACKS } from "@/lib/content/tracks";
import { getViewer } from "@/lib/identity";
import { answerStep, skipStep, startMiniInterview } from "@/lib/onboarding/actions";
import { buildQueue, nextStep, previousStep, progress, STEP_BY_ID, type Step } from "@/lib/onboarding/registry";
import { loadOnboarding, saveOnboarding, syncStudentPrefs } from "@/lib/onboarding/store";
import { SubmitButton } from "@/components/submit-button";
import { acceptConduct } from "@/lib/profiles/actions";

export const metadata: Metadata = { title: "Get started" };

export default async function StartPage(props: PageProps<"/start">) {
  const { step: requested } = await props.searchParams;
  const viewer = await getViewer();
  const rec = await loadOnboarding(viewer);
  const ctx = { signedIn: !!viewer.user };
  const a = rec.answers;

  const next = nextStep(a, ctx, rec.skipped);
  const queue = buildQueue(a, ctx);
  // Allow revisiting an earlier step via ?step= (back navigation), never jumping ahead.
  const req = typeof requested === "string" ? STEP_BY_ID[requested] : undefined;
  const reqIdx = req ? queue.findIndex((s) => s.id === req.id) : -1;
  const step: Step = req && reqIdx !== -1 && reqIdx <= queue.findIndex((s) => s.id === next.id) && req.back !== false ? req : next;

  if (step.id === "done") {
    await saveOnboarding(viewer, rec, "complete");
    if (viewer.user) await syncStudentPrefs(viewer.user.id, a);
    redirect("/home");
  }
  if (step.id === "mini" && a.miniSessionId) redirect(`/interview/${a.miniSessionId}`);

  const prev = previousStep(a, ctx, step.id);
  const shell = {
    progress: progress(a, ctx, rec.skipped),
    backHref: prev ? `/start?step=${prev.id}` : null,
    headline: step.copy.headline,
    sub: step.copy.sub,
  };
  const selected = step.writes ? a[step.writes] : undefined;

  switch (step.kind) {
    case "choice": {
      const options =
        step.id === "track"
          ? TRACKS.map((t) => ({ value: t.id, label: t.name, sub: `${t.role} interview` }))
          : step.options ?? [];
      return (
        <StepShell
          {...shell}
          footer={
            step.copy.decline ? (
              <form action={skipStep} className="text-center">
                <input type="hidden" name="step" value={step.id} />
                <SubmitButton variant="ghost">{step.copy.decline}</SubmitButton>
              </form>
            ) : null
          }
        >
          <OptionList stepId={step.id} options={options} selected={selected} action={answerStep} />
        </StepShell>
      );
    }

    case "info":
      return (
        <StepShell
          {...shell}
          footer={
            <form action={step.id === "ready" ? startMiniInterview : answerStep}>
              <input type="hidden" name="step" value={step.id} />
              <input type="hidden" name="value" value="true" />
              <SubmitButton className="w-full">{step.copy.cta ?? "Continue"}</SubmitButton>
            </form>
          }
        />
      );

    case "auth":
      return (
        <StepShell
          {...shell}
          footer={
            step.copy.decline ? (
              <form action={skipStep} className="text-center">
                <input type="hidden" name="step" value={step.id} />
                <SubmitButton variant="ghost">{step.copy.decline}</SubmitButton>
              </form>
            ) : null
          }
        >
          {step.id === "mentor_account" ? (
            <ul className="mb-6 grid gap-2 sm:grid-cols-3" aria-label="What mentoring involves">
              {[
                ["clock", "15 minutes a month", "1, 2 or 4 students. Pause anytime."],
                ["target", "One specific skill", "Students come with the exact gap they're working on."],
                ["shield", "You stay in control", "You accept each request. Your email is shared only then."],
              ].map(([icon, title, body]) => (
                <li key={title} className="rounded-2xl bg-paper-2 p-3.5">
                  <Icon name={icon as "clock"} size={16} className="text-accent" />
                  <p className="mt-2 text-[14px] font-medium">{title}</p>
                  <p className="t-meta mt-0.5">{body}</p>
                </li>
              ))}
            </ul>
          ) : null}
          <SignUpForm callbackURL="/start" cta={step.id === "save" ? "Save my report" : "Create account"} />
        </StepShell>
      );

    case "permission":
      return (
        <StepShell
          {...shell}
          footer={
            <div className="flex flex-col gap-2">
              <form action={answerStep}>
                <input type="hidden" name="step" value={step.id} />
                <input type="hidden" name="value" value="on" />
                <SubmitButton className="w-full">{step.copy.cta}</SubmitButton>
              </form>
              <form action={skipStep} className="text-center">
                <input type="hidden" name="step" value={step.id} />
                <SubmitButton variant="ghost">{step.copy.decline}</SubmitButton>
              </form>
            </div>
          }
        />
      );

    case "form":
      return (
        <StepShell {...shell}>
          {step.id === "mentor_profile" && <MentorProfileForm />}
          {step.id === "mentor_expertise" && (
            <ExpertiseForm
              tracks={TRACKS.map((t) => ({ id: t.id, name: t.name, gaps: Object.entries(t.gaps).map(([key, g]) => ({ key, name: g.concept_name })) }))}
            />
          )}
          {step.id === "mentor_availability" && <AvailabilityForm />}
          {step.id === "faculty_profile" && <FacultyForm />}
          {step.id === "conduct" && <Conduct />}
        </StepShell>
      );

    default:
      redirect("/home");
  }
}

function Conduct() {
  return (
    <form action={acceptConduct} className="flex flex-col gap-6">
      <ul className="flex list-disc flex-col gap-3 pl-5 t-body">
        <li>Be respectful and professional with every student and colleague.</li>
        <li>Never ask students for money, personal financial details or anything unrelated to their career growth.</li>
        <li>Keep what students share with you private.</li>
        <li>Report anything that feels wrong. We review every report.</li>
      </ul>
      <SubmitButton>I agree</SubmitButton>
    </form>
  );
}
