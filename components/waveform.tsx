import { cx } from "@/components/ui";

/**
 * The gap, drawn: an answer is a waveform. Covered points have bars, missed points go flat.
 * Bar *shapes* come from a fixed seed (decoration); how much is filled always comes from real data.
 * Bars are hidden from screen readers: every use must write the score or label next to it in text.
 *
 * Used only for: the logo, live voice level, a typed answer (flat), report and exercise results (one segment per
 * expected point), skill scores, and the report-building wait.
 */

export type Level = "gap" | "shaky" | "solid" | "strong";
export const LEVEL_LABEL: Record<Level, string> = { gap: "Gap", shaky: "Shaky", solid: "Solid", strong: "Strong" };

/** Same thresholds as `masteryLabel` in lib/insights (mastery is 0..1). */
export function levelOf(mastery: number | null | undefined): Level | null {
  if (mastery == null) return null;
  if (mastery >= 0.75) return "strong";
  if (mastery >= 0.55) return "solid";
  if (mastery >= 0.4) return "shaky";
  return "gap";
}

const FILL: Record<Level | "ink" | "accent" | "control", string> = {
  gap: "bg-gap",
  shaky: "bg-shaky",
  solid: "bg-solid",
  strong: "bg-strong",
  ink: "bg-ink",
  accent: "bg-accent",
  control: "bg-control",
};
export type WaveColor = keyof typeof FILL;

/** Deterministic bar heights in 0.1..1 (the reference mockups' formula), so a skill's shape never changes. */
export function barShape(n: number, seed = 0): number[] {
  return Array.from({ length: n }, (_, i) => {
    const t = i + seed;
    const s = Math.abs(Math.sin(t * 0.42)) * 0.6 + Math.abs(Math.sin(t * 1.9 + 1)) * 0.4;
    return Math.min(1, 0.1 + 0.9 * s * (0.45 + 0.55 * Math.abs(Math.sin(t * 0.13 + 0.6))));
  });
}

/** Seed from a string (a skill key, a question), so the same thing always draws the same shape. */
export function seedOf(key: string) {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 997;
  return h;
}

/** A bar: `h` is 0..1 of the height, or null for a flat dot. */
export type Bar = { h: number | null; color: WaveColor };

/** The one drawing primitive. Flat bars are 5px dots on the middle line. */
export function Waveform({ bars, height = 36, className, animate }: { bars: Bar[]; height?: number; className?: string; animate?: boolean }) {
  return (
    <div aria-hidden className={cx("flex items-center justify-between gap-px", className)} style={{ height }}>
      {bars.map((b, i) => (
        <span
          // remount when a bar fills, so it grows in once (only where `animate` asks for it)
          key={animate ? `${i}-${b.h == null ? "f" : "b"}` : i}
          className={cx("min-w-px max-w-[5px] flex-1 rounded-full", FILL[b.color], animate && b.h != null && "wave-in")}
          style={{ height: b.h == null ? 5 : `max(5px, ${Math.round(b.h * 100)}%)` }}
        />
      ))}
    </div>
  );
}

/** Bars up to `value` of `max`, flat after. Null value = untested: all flat in the control border color. */
export function fillBars({ value, max, count, seed = 0, color }: { value: number | null; max: number; count: number; seed?: number; color: WaveColor }): Bar[] {
  const shape = barShape(count, seed);
  if (value == null) return shape.map(() => ({ h: null, color: "control" }));
  const on = Math.round((Math.max(0, Math.min(value, max)) / max) * count);
  return shape.map((h, i) => ({ h: i < on ? h : null, color: i < on ? color : "control" }));
}

/**
 * A skill score: bars up to the score in its level color, flat after. Untested is all flat.
 * Writes the level and score next to the bars (the bars themselves are hidden from screen readers).
 */
export function ScoreWave({
  score,
  max = 5,
  level,
  seed = 0,
  count = 20,
  height = 36,
  width = "min(200px, 40vw)",
  showText = true,
}: {
  score: number | null;
  max?: number;
  level: Level | null;
  seed?: number;
  count?: number;
  height?: number;
  width?: string;
  showText?: boolean;
}) {
  const color: WaveColor = level ?? "control";
  return (
    <span className="inline-flex items-center gap-4">
      <span style={{ width }} className="block shrink-0">
        <Waveform bars={fillBars({ value: score, max, count, seed, color })} height={height} />
      </span>
      {showText ? (
        <span className="t-num w-10 text-right text-muted">{score == null ? <span className="sr-only">Not tested</span> : `${formatScore(score)}/${max}`}</span>
      ) : null}
    </span>
  );
}

const formatScore = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * Report and exercise results: one segment per expected point, bars if covered, flat dots in the gap color if
 * missed. Each segment is labelled underneath with the point and whether it was said.
 */
export function PointsWave({
  points,
  seed = 0,
  perPoint = 28,
  height = 104,
  coveredNote = "You said this.",
  missedNote = "Missed",
}: {
  points: { text: string; hit: boolean }[];
  seed?: number;
  perPoint?: number;
  height?: number;
  coveredNote?: string;
  missedNote?: string;
}) {
  if (!points.length) return null;
  return (
    <ul className="flex flex-wrap gap-y-6">
      {points.map((p, i) => {
        const bars: Bar[] = p.hit ? barShape(perPoint, seed + i * perPoint).map((h) => ({ h, color: "ink" })) : Array.from({ length: perPoint }, () => ({ h: null, color: "gap" }));
        return (
          <li key={i} className="min-w-0 flex-[1_1_220px]">
            <Waveform bars={bars} height={height} className="pr-1.5" />
            <p className={cx("mt-3 pr-5 t-label", p.hit ? "text-ink" : "text-gap")}>{p.text}</p>
            <p className="mt-0.5 pr-5 t-small text-muted">{p.hit ? coveredNote : missedNote}</p>
          </li>
        );
      })}
    </ul>
  );
}

/** The report-building wait: fills as real steps finish. The caller writes which step is running. */
export function ProgressWave({ done, total, count = 60, seed = 3, height = 64 }: { done: number; total: number; count?: number; seed?: number; height?: number }) {
  return <Waveform bars={fillBars({ value: done, max: Math.max(1, total), count, seed, color: "accent" })} height={height} animate />;
}

/**
 * Live voice: real mic levels (0..1, newest last), padded with flat dots until there is enough sound.
 * A typed answer has no audio: pass `levels={[]}` for a flat line, and say what's happening in text next to it.
 */
export function LiveWave({ levels, count = 90, height = 190 }: { levels: number[]; count?: number; height?: number }) {
  const recent = levels.slice(-count);
  const pad = count - recent.length;
  const bars: Bar[] = [
    ...Array.from({ length: pad }, (): Bar => ({ h: null, color: "control" })),
    ...recent.map((l): Bar => (l < 0.04 ? { h: null, color: "accent" } : { h: Math.min(1, l), color: "accent" })),
  ];
  return <Waveform bars={bars} height={height} />;
}
