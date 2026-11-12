import Link from "next/link";
import type { ReactNode } from "react";
import { ProgressBar } from "@/components/ui";
import { BRAND } from "@/lib/brand";

/** One constant frame for every onboarding step: only the middle changes. */
export function StepShell({
  progress,
  backHref,
  headline,
  sub,
  icon,
  children,
  footer,
}: {
  progress: number;
  backHref?: string | null;
  headline: string;
  sub?: string;
  icon?: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pb-6 pt-4">
      <div className="flex items-center gap-4">
        {backHref ? (
          <Link href={backHref} aria-label="Back" className="press -ml-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-paper-2">
            <span aria-hidden className="text-xl">‹</span>
          </Link>
        ) : (
          <Link href="/" className="t-label shrink-0">{BRAND.name}</Link>
        )}
        <ProgressBar value={progress} label="Setup progress" />
      </div>
      <main className="step-in flex flex-1 flex-col pt-10 md:pt-16">
        {icon ? <div aria-hidden className="mb-6 text-4xl">{icon}</div> : null}
        <h1 className="t-title" tabIndex={-1}>{headline}</h1>
        {sub ? <p className="t-body mt-3 text-ink-2">{sub}</p> : null}
        <div className="mt-8 flex-1">{children}</div>
      </main>
      {footer ? <div className="pb-safe sticky bottom-0 bg-paper pt-4">{footer}</div> : null}
    </div>
  );
}

export function OptionList({
  stepId,
  options,
  selected,
  action,
}: {
  stepId: string;
  options: { value: string | number; label: string; sub?: string; icon?: string }[];
  selected?: unknown;
  action: (fd: FormData) => Promise<void>;
}) {
  return (
    <form action={action} role="radiogroup" aria-label="Options" className="flex flex-col gap-3">
      <input type="hidden" name="step" value={stepId} />
      {options.map((o) => {
        const on = selected === o.value;
        return (
          <button
            key={String(o.value)}
            type="submit"
            name="value"
            value={String(o.value)}
            role="radio"
            aria-checked={on}
            className={
              "press flex min-h-14 w-full items-center gap-4 rounded-2xl border px-5 py-4 text-left " +
              (on ? "border-accent bg-accent-soft" : "border-rule hover:border-ink-2")
            }
          >
            {o.icon ? <span aria-hidden className="text-2xl">{o.icon}</span> : null}
            <span className="flex-1">
              <span className="block t-card !text-base">{o.label}</span>
              {o.sub ? <span className="mt-0.5 block t-meta">{o.sub}</span> : null}
            </span>
            {on ? <span aria-hidden className="text-accent">✓</span> : null}
          </button>
        );
      })}
    </form>
  );
}
