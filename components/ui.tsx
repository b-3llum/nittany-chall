import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink hover:opacity-90",
  secondary: "border border-rule bg-paper text-ink hover:bg-paper-2",
  ghost: "text-ink-2 hover:text-ink",
  danger: "bg-bad text-white hover:opacity-90",
};
const base =
  "press inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 t-label " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40";

export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cx(base, variants[variant], className)} {...p} />;
}

export function LinkButton({ variant = "primary", className, ...p }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cx(base, variants[variant], className)} {...p} />;
}

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={cx("rounded-card border border-rule bg-paper p-5", className)} {...p} />;
}

export function Pill({ tone = "neutral", children }: { tone?: "neutral" | "good" | "bad" | "warn" | "accent"; children: ReactNode }) {
  const tones = {
    neutral: "bg-paper-2 text-ink",
    good: "bg-good-soft text-good",
    bad: "bg-bad-soft text-bad",
    warn: "bg-warn-soft text-warn",
    accent: "bg-accent-soft text-accent",
  };
  return <span className={cx("inline-flex items-center rounded-full px-3 py-1 t-meta !text-current", tones[tone])}>{children}</span>;
}

export function Field({ label, hint, error, ...p }: ComponentProps<"input"> & { label: string; hint?: string; error?: string }) {
  const id = p.id ?? p.name;
  return (
    <label htmlFor={id} className="block">
      <span className="t-label">{label}</span>
      <input
        id={id}
        className={cx(
          "mt-2 block w-full rounded-xl border bg-paper-2 px-4 py-3 t-body outline-none focus:border-accent",
          error ? "border-bad" : "border-rule",
        )}
        aria-invalid={!!error}
        {...p}
      />
      {error ? <span role="alert" className="mt-1 block t-small text-bad">{error}</span> : hint ? <span className="mt-1 block t-meta">{hint}</span> : null}
    </label>
  );
}

export function TextArea({ label, ...p }: ComponentProps<"textarea"> & { label: string }) {
  const id = p.id ?? p.name;
  return (
    <label htmlFor={id} className="block">
      <span className="t-label">{label}</span>
      <textarea
        id={id}
        className="mt-2 block w-full rounded-xl border border-rule bg-paper-2 px-4 py-3 t-body outline-none focus:border-accent"
        {...p}
      />
    </label>
  );
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? "Progress"} className="h-1.5 w-full overflow-hidden rounded-full bg-paper-2">
      {/* scaleX, not width: stays on the compositor, no layout per frame */}
      <div
        className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-300 ease-[var(--ease-out)]"
        style={{ transform: `scaleX(${pct / 100})` }}
      />
    </div>
  );
}

export function ScoreBar({ score, max }: { score: number; max: number }) {
  const ratio = score / max;
  const tone = ratio >= 0.7 ? "bg-good" : ratio >= 0.45 ? "bg-warn" : "bg-bad";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper-2" aria-hidden>
      <div className={cx("h-full w-full origin-left rounded-full", tone)} style={{ transform: `scaleX(${ratio})` }} />
    </div>
  );
}

export { cx };
