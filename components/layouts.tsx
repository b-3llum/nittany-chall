import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { cx } from "@/components/ui";

/*
 * The three layouts. Every screen uses one; no screen is a grid of cards.
 *
 *   Focus  setup, interview, exercises, sign in/up. No app navigation: a slim bar with progress and a way out.
 *   Story  report, skill page. A very large headline that says the finding, the evidence, one next step,
 *          then supporting detail, closed until asked for.
 *   List   Today, Skills, Interviews, exercises, mentors, mentor and faculty homes. One lead item, then plain
 *          rows split by thin lines.
 *
 * Shared: content up to 1240px (.wrap), reading text up to ~70ch (.measure), one lead element and one main button
 * per screen, grouping by space and thin lines. A filled surface is only for a real object (input, dialog, code,
 * or the single next-step band). If a number is zero or there isn't enough data, leave the block out.
 */

/* ── Focus ─────────────────────────────────────────────────────────────── */

/**
 * Focus layout: one thing fills the screen. `progress` is plain text ("Question 2 of 5", a timer); `exit` is the
 * single way out ("Leave", "Back"). `who` sits on the left instead of the logo when someone is talking to you.
 */
export function FocusLayout({
  who,
  progress,
  exit,
  children,
  mainClassName,
}: {
  who?: ReactNode;
  progress?: ReactNode;
  exit?: { href: string; label: string } | ReactNode;
  children: ReactNode;
  mainClassName?: string;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="wrap flex flex-wrap items-center justify-between gap-x-7 gap-y-1 pb-4 pt-[max(1rem,env(safe-area-inset-top,0px))]">
        {who ?? (
          <Link href="/" className="flex min-h-11 items-center" aria-label="Gapcheck home">
            <Logo size={28} />
          </Link>
        )}
        <div className="flex items-center gap-6 text-[17px] text-muted t-num">
          {progress}
          {isLink(exit) ? (
            <Link href={exit.href} className="flex min-h-11 items-center font-semibold text-ink hover:text-accent">
              {exit.label}
            </Link>
          ) : (
            exit
          )}
        </div>
      </header>
      <main id="main" className={cx("wrap flex-1 pb-12 pt-[clamp(28px,6vw,84px)]", mainClassName)}>
        {children}
      </main>
    </div>
  );
}

const isLink = (x: unknown): x is { href: string; label: string } => !!x && typeof x === "object" && "href" in x && "label" in x;

/* ── Story and List: shared pieces ─────────────────────────────────────── */

/**
 * The lead: the one element on the screen that is clearly bigger than anything else.
 * `kicker` is a short plain line above ("You're working on"), never an all-caps label.
 */
export function Lead({ kicker, title, children, className }: { kicker?: ReactNode; title: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <header className={cx("pt-[clamp(8px,2vw,24px)]", className)}>
      {kicker ? <p className="mb-2.5 t-lede">{kicker}</p> : null}
      <h1 className="t-display max-w-[900px]">{title}</h1>
      {children ? <div className="mt-6 max-w-[640px] t-lede">{children}</div> : null}
    </header>
  );
}

/** A titled part of a Story or List page, spaced well apart from the one before it. */
export function Section({ title, action, children, className, id }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx("pt-[clamp(56px,8vw,100px)]", className)} aria-labelledby={id && title ? `${id}-h` : undefined}>
      {title || action ? (
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          {title ? <h2 id={id ? `${id}-h` : undefined} className="t-section">{title}</h2> : null}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Plain rows split by thin lines (the List layout's body). */
export function Rows({ children, className, ordered }: { children: ReactNode; className?: string; ordered?: boolean }) {
  const Tag = ordered ? "ol" : "ul";
  return <Tag className={cx("border-t border-line", className)}>{children}</Tag>;
}

/**
 * One row. With `href` the whole row is a link. `title` leads, `meta` is a muted second line, `end` sits on the
 * right (a status word, a score, a plain action). `children` go between (a waveform, say).
 */
export function Row({ href, title, meta, end, children, className }: { href?: string; title: ReactNode; meta?: ReactNode; end?: ReactNode; children?: ReactNode; className?: string }) {
  const body = (
    <>
      <span className="min-w-0 flex-[1_1_240px]">
        <span className="block text-[19px] font-semibold break-anywhere">{title}</span>
        {meta ? <span className="block t-small text-muted">{meta}</span> : null}
      </span>
      {children}
      {end ? <span className="shrink-0 font-semibold">{end}</span> : null}
    </>
  );
  const cls = cx("row flex min-h-[68px] flex-wrap items-center gap-x-6 gap-y-2 border-b border-line py-3", className);
  return <li>{href ? <Link href={href} className={cx(cls, "hover:text-ink")}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
}

/**
 * The single next-step band: the only filled surface a Story page gets besides real objects.
 * Holds the screen's one main button.
 */
export function NextStep({ title, children, action, className }: { title: ReactNode; children?: ReactNode; action: ReactNode; className?: string }) {
  return (
    <section className={cx("mt-[clamp(40px,6vw,72px)] rounded-[24px] bg-surface px-[clamp(20px,4vw,44px)] py-[clamp(24px,4vw,40px)]", className)}>
      <h2 className="t-section">{title}</h2>
      {children ? <div className="mt-3 measure t-body text-muted">{children}</div> : null}
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">{action}</div>
    </section>
  );
}

/** Supporting detail that stays closed until asked for (Story pages): a row that opens in place. */
export function Disclosure({ summary, meta, children, defaultOpen }: { summary: ReactNode; meta?: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="group border-b border-line" open={defaultOpen}>
      <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-6 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-[19px] font-semibold">{summary}</span>
          {meta ? <span className="block t-small text-muted">{meta}</span> : null}
        </span>
        <span aria-hidden className="shrink-0 text-[22px] leading-none text-muted transition-transform duration-200 ease-[var(--ease-out)] group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="pb-8 pt-1">{children}</div>
    </details>
  );
}

/** Story layout: an article that reads top to bottom. */
export function Story({ children, className }: { children: ReactNode; className?: string }) {
  return <article className={cx("pb-16", className)}>{children}</article>;
}

/** List layout: a lead item, then rows. */
export function ListPage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("pb-16", className)}>{children}</div>;
}
