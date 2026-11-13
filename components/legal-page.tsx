import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/shell/sidebar";
import { BRAND } from "@/lib/brand";

/** Plain reading layout for the privacy and terms pages. */
export function LegalPage({ title, updated, intro, children }: { title: string; updated?: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="frame-glow min-h-dvh">
      <header className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-4 md:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">{BRAND.name}</span>
        </Link>
        <Link href="/" className="t-meta inline-flex items-center gap-1 hover:text-ink"><Icon name="left" size={14} />Home</Link>
      </header>
      <main className="mx-auto w-full max-w-3xl px-4 pb-20 pt-6 md:px-8">
        <article className="rounded-card border border-rule bg-paper p-6 shadow-[var(--shadow)] md:p-10">
          {updated ? <p className="t-eyebrow">Last updated {updated}</p> : null}
          <h1 className="t-title mt-2">{title}</h1>
          <div className="t-body measure mt-4 text-ink-2">{intro}</div>
          <div className="legal mt-8 flex flex-col gap-8">{children}</div>
        </article>
      </main>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="t-section">{title}</h2>
      <div className="t-body measure flex flex-col gap-3 text-ink-2 [&_li]:ml-5 [&_li]:list-disc [&_strong]:font-medium [&_strong]:text-ink [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">{children}</div>
    </section>
  );
}
