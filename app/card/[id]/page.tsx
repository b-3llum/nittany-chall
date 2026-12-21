import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ring } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { LinkButton, Pill, ScoreBar } from "@/components/ui";
import { readinessBand } from "@/lib/format";
import { BRAND } from "@/lib/brand";
import { countView, loadCard } from "@/lib/share";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const card = await loadCard((await params).id);
  if (!card) return { title: "Card not found", robots: { index: false } };
  const who = card.name ?? "A Penn State student";
  return {
    // one scoring rule: a mini interview is an early read, never a number (older mini cards still open)
    title: card.mode === "mini" ? `${who}: early read, ${readinessBand(card.readiness).toLowerCase()}` : `${who}: interview readiness ${card.readiness}/10`,
    description: `${card.role} mock technical interview on ${BRAND.name}.${card.top.length ? ` Strongest: ${card.top.map((t) => t.name).join(", ")}.` : ""}`,
    robots: { index: false, follow: false },
  };
}

export default async function CardPage({ params }: Props) {
  const { id } = await params;
  const card = await loadCard(id);
  if (!card) notFound();
  await countView(id);
  const tone = card.readiness >= 7 ? "mint" : card.readiness >= 5 ? "sky" : "rose";
  const date = card.date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  return (
    <div className="frame-glow min-h-dvh">
      <header className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-4 md:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">{BRAND.name}</span>
        </Link>
        <LinkButton href="/" size="sm" variant="secondary">Try it free</LinkButton>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 pb-20 pt-4 md:px-8">
        <article className="enter rounded-card border border-rule bg-paper p-6 shadow-[var(--shadow)] md:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="lilac">{card.mode === "mini" ? "Mini" : "Full"} mock interview</Pill>
            <Pill>{date}</Pill>
          </div>
          <h1 className="t-title mt-4 break-anywhere">{card.name ?? "A Penn State student"}</h1>
          <p className="t-body mt-1 text-ink-2">{card.role}</p>

          <div className="mt-8 grid gap-8 md:grid-cols-[auto_1fr] md:items-center">
            <div className="flex items-center gap-5">
              <Ring value={card.readiness} max={10} size={132} stroke={12} tone={tone} label={card.mode === "mini" ? "Early read" : "Interview readiness"}>
                {card.mode === "mini" ? (
                  <span className="px-4 text-center text-[17px] font-semibold leading-tight">{readinessBand(card.readiness)}</span>
                ) : (
                  <span className="text-[34px] font-semibold t-num">{card.readiness}<span className="text-[16px] text-ink-3">/10</span></span>
                )}
              </Ring>
              <div className="flex flex-col gap-2">
                <p className="t-eyebrow">{card.mode === "mini" ? "Early read" : "Interview readiness"}</p>
                {card.growth ? (
                  <Pill tone={card.growth > 0 ? "mint" : "neutral"}>{card.growth > 0 ? "+" : ""}{card.growth} since first try</Pill>
                ) : null}
              </div>
            </div>

            <div className={card.top.length ? "flex flex-col gap-4" : "hidden"}>
              <p className="t-eyebrow">Strongest skills</p>
              {card.top.map((t) => (
                <div key={t.name}>
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="text-[14px] font-medium">{t.name}</p>
                    <p className="t-meta t-num">{t.score}/5</p>
                  </div>
                  <div className="mt-2"><ScoreBar score={t.score} max={5} /></div>
                </div>
              ))}
            </div>
          </div>

          {card.strengths.length ? (
            <div className="mt-8 flex flex-wrap gap-2">
              {card.strengths.map((s) => <Pill key={s} tone="mint"><Icon name="check" size={12} />{s}</Pill>)}
            </div>
          ) : null}
          {card.practicing ? <p className="t-small mt-6 rounded-xl bg-peach-soft px-4 py-3 text-peach">Now practicing: {card.practicing}</p> : null}

          <p className="t-meta mt-8 border-t border-rule pt-4">
            Scored by an AI interviewer on real technical interview questions. Answers and transcript stay private to the student.
          </p>
        </article>

        <section className="mt-6 rounded-card bg-lilac-soft p-6 text-center">
          <p className="t-section">How ready are you?</p>
          <p className="t-body measure mx-auto mt-2 text-ink-2">Take a free mock technical interview, see your #1 gap, and practice with Penn State mentors.</p>
          <div className="mt-4 flex justify-center"><LinkButton href="/">Start a mock interview</LinkButton></div>
        </section>
        <p className="t-meta mt-6 text-center">A student project by Team Pingu. Not an official Penn State service.</p>
      </main>
    </div>
  );
}
