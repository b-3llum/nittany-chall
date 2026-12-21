import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent";
// One main button per screen (primary, filled accent); everything else is outlined or a plain link.
const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:brightness-110",
  accent: "bg-accent text-on-accent hover:brightness-110",
  secondary: "border-[1.5px] border-control bg-transparent text-ink hover:bg-surface",
  ghost: "text-ink hover:text-accent",
  danger: "border-[1.5px] border-gap bg-transparent text-gap hover:bg-surface",
};
// Pills at least 44px tall; `sm` is still a full touch target, just narrower.
const sizes = { md: "min-h-12 px-6", sm: "min-h-11 px-5" };
const base =
  "press hit inline-flex items-center justify-center gap-2 rounded-full t-label whitespace-nowrap " +
  "disabled:cursor-not-allowed disabled:opacity-40";

type BtnProps = { variant?: Variant; size?: keyof typeof sizes };

export function Button({ variant = "primary", size = "md", className, ...p }: ComponentProps<"button"> & BtnProps) {
  return <button className={cx(base, sizes[size], variants[variant], className)} {...p} />;
}

export function LinkButton({ variant = "primary", size = "md", className, ...p }: ComponentProps<typeof Link> & BtnProps) {
  return <Link className={cx(base, sizes[size], variants[variant], className)} {...p} />;
}

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={cx("min-w-0 rounded-card border border-rule bg-paper p-5 shadow-[var(--shadow)]", className)} {...p} />;
}

/** Dashboard panel: a card with a small header row (title, optional hint and action). */
export function Panel({
  title,
  hint,
  action,
  className,
  bodyClassName,
  children,
}: {
  title: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section className={cx("flex min-w-0 flex-col rounded-card border border-rule bg-paper shadow-[var(--shadow)]", className)}>
      <header className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <h2 className="t-card">{title}</h2>
          {hint ? <p className="t-meta mt-0.5">{hint}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
      <div className={cx("flex-1 px-5 pb-5 pt-3", bodyClassName)}>{children}</div>
    </section>
  );
}

/**
 * A Panel that folds: secondary detail stays one click away instead of lengthening the page.
 * Native <details>, so it works without JS, is keyboard accessible and is found by in-page search.
 */
export function FoldPanel({
  title,
  hint,
  meta,
  open,
  className,
  children,
}: {
  title: ReactNode;
  hint?: ReactNode;
  /** short summary shown on the closed header, e.g. a count */
  meta?: ReactNode;
  open?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details open={open} className={cx("group min-w-0 rounded-card border border-rule bg-paper shadow-[var(--shadow)]", className)}>
      <summary className="press flex cursor-pointer list-none items-center gap-3 rounded-card px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <h2 className="t-card">{title}</h2>
          {hint ? <span className="t-meta mt-0.5 block">{hint}</span> : null}
        </span>
        {meta ? <span className="t-meta t-num shrink-0">{meta}</span> : null}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className="shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out)] group-open:rotate-180">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="enter-soft px-5 pb-5">{children}</div>
    </details>
  );
}

export type Tone = "neutral" | "good" | "bad" | "warn" | "accent" | "lilac" | "sky" | "mint" | "peach" | "rose" | "lemon";
export const toneSoft: Record<Tone, string> = {
  neutral: "bg-paper-2 text-ink",
  good: "bg-good-soft text-good",
  bad: "bg-bad-soft text-bad",
  warn: "bg-warn-soft text-warn",
  accent: "bg-accent-soft text-accent",
  lilac: "bg-lilac-soft text-lilac",
  sky: "bg-sky-soft text-sky",
  mint: "bg-mint-soft text-mint",
  peach: "bg-peach-soft text-peach",
  rose: "bg-rose-soft text-rose",
  lemon: "bg-lemon-soft text-lemon",
};

export function Pill({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-medium leading-5", toneSoft[tone], className)}>{children}</span>;
}

/** Filter chips (URL-driven, like "All · Cyber · SWE"). */
export function Chips({ items, active }: { items: { href: string; label: ReactNode; key: string }[]; active: string }) {
  return (
    <nav className="flex flex-wrap items-center gap-1.5" aria-label="Filter">
      {items.map((i) => {
        const on = i.key === active;
        return (
          <Link
            key={i.key}
            href={i.href}
            aria-current={on ? "true" : undefined}
            scroll={false}
            className={cx(
              "press hit inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium",
              on ? "bg-ink text-paper" : "bg-paper-2 text-ink-2 hover:text-ink",
            )}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function PageHeader({ title, description, actions, children }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="t-title">{title}</h1>
          {description ? <p className="t-small measure mt-1.5 text-ink-2">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-rule px-6 py-10 text-center">
      {icon ? <div className="mb-1 text-ink-3">{icon}</div> : null}
      <p className="t-label">{title}</p>
      {body ? <p className="t-small measure text-ink-2">{body}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** Initials on the line color. Avatars get no color of their own (`tone` is kept for old callers and ignored). */
export function Avatar({ name, size = 36 }: { name: string; size?: number; tone?: Tone }) {
  const initials = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-line font-semibold text-ink"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {initials}
    </span>
  );
}

export function Field({ label, hint, error, ...p }: ComponentProps<"input"> & { label: string; hint?: string; error?: string }) {
  const id = p.id ?? p.name;
  return (
    <label htmlFor={id} className="block">
      <span className="t-label">{label}</span>
      <input
        id={id}
        className={cx(
          "mt-2 block min-h-12 w-full rounded-xl border-[1.5px] bg-surface px-4 py-3 t-body focus:border-accent",
          error ? "border-gap" : "border-control",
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
        className="mt-2 block w-full rounded-xl border-[1.5px] border-control bg-surface px-4 py-3 t-body focus:border-accent"
        {...p}
      />
    </label>
  );
}

export function ProgressBar({ value, label, tone = "bg-accent" }: { value: number; label?: string; tone?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? "Progress"} className="h-1.5 w-full overflow-hidden rounded-full bg-paper-3">
      {/* scaleX, not width: stays on the compositor, no layout per frame */}
      <div
        className={cx("h-full w-full origin-left rounded-full transition-transform duration-300 ease-[var(--ease-out)]", tone)}
        style={{ transform: `scaleX(${pct / 100})` }}
      />
    </div>
  );
}

export function ScoreBar({ score, max }: { score: number; max: number }) {
  const ratio = score / max;
  const tone = ratio >= 0.7 ? "bg-good" : ratio >= 0.45 ? "bg-warn" : "bg-bad";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper-3" aria-hidden>
      <div className={cx("h-full w-full origin-left rounded-full", tone)} style={{ transform: `scaleX(${ratio})` }} />
    </div>
  );
}

export { cx };
