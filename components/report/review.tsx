import { Icon } from "@/components/icons";
import { Pill, cx, type Tone } from "@/components/ui";
import { paceBand, type Delivery } from "@/lib/delivery";
import type { QuestionReview } from "@/lib/db/schema";
import { plural } from "@/lib/format";

const VERDICT: Record<QuestionReview["verdict"], { tone: Tone; label: string }> = {
  strong: { tone: "mint", label: "Strong" },
  partial: { tone: "lemon", label: "Partial" },
  missed: { tone: "rose", label: "Missed" },
};

/** Question by question: what you said, what a strong answer covers (hit or missed), and one tip. */
export function QuestionReviewList({ items, gapName, hints = {} }: { items: QuestionReview[]; gapName: (gap: string) => string; hints?: Record<number, number> }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((r, i) => {
        const v = VERDICT[r.verdict];
        const hit = r.points.filter((p) => p.hit).length;
        return (
          <li key={r.q}>
            <details className="group rounded-xl border border-rule bg-paper open:bg-paper-2/50" open={i === 0}>
              <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
                <span className="t-num mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-paper-3 text-[11px] font-semibold">{r.q}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <Pill tone={v.tone}>{v.label}</Pill>
                    {/* posting questions are named by the posting's own skill (gapName maps it), and say where they came from */}
                    {r.qid?.startsWith("job-") ? <span className="t-meta">From the posting{r.gap ? ` · ${gapName(r.gap)}` : ""}</span> : r.gap ? <span className="t-meta">{gapName(r.gap)}</span> : null}
                    <span className="t-meta t-num">· {hit}/{r.points.length} points</span>
                    {hints[r.q] ? <span className="t-meta">· {plural(hints[r.q], "hint")}</span> : null}
                  </span>
                  <span className="mt-1.5 block text-[14px] font-medium leading-snug">{r.question}</span>
                </span>
                <Icon name="down" size={16} className="mt-1 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2 sm:pl-13">
                <div>
                  <p className="t-eyebrow">What you said</p>
                  <p className="t-small mt-1.5 text-ink-2">{r.you}</p>
                </div>
                <div>
                  <p className="t-eyebrow">A strong answer covers</p>
                  <ul className="mt-1.5 flex flex-col gap-1.5">
                    {r.points.map((p, k) => (
                      <li key={k} className="flex gap-2 text-[13px] leading-snug">
                        <span className={cx("mt-px inline-flex size-4 shrink-0 items-center justify-center rounded-full", p.hit ? "bg-mint-soft text-mint" : "border border-rule")}>
                          {p.hit ? <Icon name="check" size={10} /> : null}
                        </span>
                        <span className={p.hit ? "" : "text-ink-2"}>{p.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="flex gap-2 rounded-lg bg-lilac-soft px-3 py-2 text-[13px] text-ink sm:col-span-2">
                  <Icon name="bolt" size={14} className="mt-0.5 shrink-0 text-lilac" />
                  {r.tip}
                </p>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

/** Pace gauge: 60–220 wpm, ideal band shaded, marker at your pace. */
function PaceGauge({ wpm }: { wpm: number }) {
  const pos = (v: number) => Math.max(0, Math.min(1, (v - 60) / 160));
  const band = paceBand(wpm);
  return (
    <div>
      <div className="relative h-2 rounded-full bg-paper-3">
        <span className="absolute inset-y-0 rounded-full bg-mint/35" style={{ left: `${pos(120) * 100}%`, right: `${(1 - pos(170)) * 100}%` }} />
        <span
          className={cx("absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper", band === "good" ? "bg-mint" : "bg-warn")}
          style={{ left: `${pos(wpm) * 100}%` }}
        />
      </div>
      <div className="t-meta mt-1 flex justify-between"><span>Slow</span><span>Ideal 120–170</span><span>Fast</span></div>
    </div>
  );
}

const TILE_BG: Partial<Record<Tone, string>> = { mint: "bg-mint-soft", lemon: "bg-lemon-soft", rose: "bg-rose-soft", sky: "bg-sky-soft" };

export function DeliveryPanel({ d }: { d: Delivery }) {
  const tiles: { label: string; value: string; sub: string; tone: Tone }[] = [
    d.wpm != null
      ? { label: "Pace", value: `${d.wpm}`, sub: "words / min", tone: paceBand(d.wpm) === "good" ? "mint" : "lemon" }
      : { label: "Answers", value: String(d.answers), sub: "typed", tone: "sky" },
    {
      label: "Filler words",
      value: d.fillersPerMin != null ? `${d.fillersPerMin}` : `${d.fillers}`,
      sub: d.fillersPerMin != null ? "per minute" : `${d.fillerRate} per 100 words`,
      tone: d.fillerRate >= 4 ? "rose" : d.fillerRate >= 2 ? "lemon" : "mint",
    },
    { label: "Avg answer", value: `${d.avgWords}`, sub: `words · ${d.shortest}–${d.longest}`, tone: d.avgWords < 35 || d.avgWords > 220 ? "lemon" : "mint" },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        {tiles.map((t) => (
          <div key={t.label} className={cx("rounded-xl p-3", TILE_BG[t.tone])}>
            <p className="text-[11px] font-medium text-ink-2">{t.label}</p>
            <p className="t-num mt-1 text-[20px] font-semibold leading-none">{t.value}</p>
            <p className="mt-1 text-[11px] text-ink-2">{t.sub}</p>
          </div>
        ))}
      </div>
      {d.wpm != null ? <PaceGauge wpm={d.wpm} /> : null}
      <ul className="flex flex-col gap-2">
        {d.tips.map((t) => (
          <li key={t} className="flex gap-2 text-[13px] leading-snug">
            <Icon name="bolt" size={14} className="mt-0.5 shrink-0 text-accent" />
            {t}
          </li>
        ))}
      </ul>
      <p className="t-meta">
        {d.voiceAnswers ? `Based on ${plural(d.voiceAnswers, "spoken answer")}${d.answers > d.voiceAnswers ? ` and ${plural(d.answers - d.voiceAnswers, "typed answer")}` : ""}.` : "Answer out loud next time to see your pace."}
      </p>
    </div>
  );
}

/** What worked and what to improve, for the unscored parts (intro pitch, experience story). */
export function FeedbackPair({ title, good, improve }: { title: string; good: string[]; improve: string[] }) {
  if (!good.length && !improve.length) return null;
  return (
    <div>
      <p className="t-label">{title}</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {good.map((g, i) => (
          <li key={`g${i}`} className="flex gap-2 text-[14px] leading-snug">
            <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-mint-soft text-mint"><Icon name="check" size={10} /></span>
            {g}
          </li>
        ))}
        {improve.map((g, i) => (
          <li key={`i${i}`} className="flex gap-2 text-[14px] leading-snug text-ink-2">
            <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-lemon-soft text-lemon"><Icon name="arrow" size={10} /></span>
            {g}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Specific things to look into next, each with why. */
export function StudyList({ items }: { items: { topic: string; why: string }[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {items.map((s, i) => (
        <li key={s.topic} className="flex gap-3">
          <span className="t-num inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-sky-soft text-[12px] font-semibold text-sky">{i + 1}</span>
          <div className="min-w-0">
            <p className="text-[14px] font-medium">
              <a className="link" href={`https://www.google.com/search?q=${encodeURIComponent(s.topic)}`} target="_blank" rel="noreferrer">{s.topic}</a>
            </p>
            <p className="t-small text-ink-2">{s.why}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}