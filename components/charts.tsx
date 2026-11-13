import { cx, type Tone } from "@/components/ui";

const strokeVar: Record<Tone, string> = {
  neutral: "var(--ink-3)",
  good: "var(--good)",
  bad: "var(--bad)",
  warn: "var(--warn)",
  accent: "var(--accent)",
  lilac: "var(--lilac)",
  sky: "var(--sky)",
  mint: "var(--mint)",
  peach: "var(--peach)",
  rose: "var(--rose)",
  lemon: "var(--lemon)",
};

/** Circular progress. value/max; center content is children. */
export function Ring({
  value,
  max,
  size = 96,
  stroke = 9,
  tone = "accent",
  label,
  children,
}: {
  value: number | null;
  max: number;
  size?: number;
  stroke?: number;
  tone?: Tone;
  label: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = value == null ? 0 : Math.max(0, Math.min(1, value / max));
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--paper-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={strokeVar[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="ring-in"
          style={{ "--c": c } as React.CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/** Line + soft area chart with labelled points. Uniformly scaled SVG (text stays crisp). */
export function TrendChart({
  points,
  max,
  height = 180,
  tone = "accent",
  empty,
}: {
  points: { label: string; value: number; note?: string }[];
  max: number;
  height?: number;
  tone?: Tone;
  empty?: React.ReactNode;
}) {
  if (points.length === 0) return <div className="flex items-center justify-center" style={{ minHeight: height }}>{empty}</div>;
  // The SVG scales uniformly, so one drawing can't suit both widths: a wide one for desktop, a narrow one for phones
  // (otherwise phone labels shrink to ~4px).
  return (
    <>
      <div className="hidden sm:block"><TrendSvg points={points} max={max} H={height} W={960} tone={tone} maxLabels={12} /></div>
      <div className="sm:hidden"><TrendSvg points={points} max={max} H={Math.round(height * 0.9)} W={400} tone={tone} maxLabels={5} /></div>
    </>
  );
}

function TrendSvg({ points, max, H, W, tone, maxLabels }: { points: { label: string; value: number; note?: string }[]; max: number; H: number; W: number; tone: Tone; maxLabels: number }) {
  const padL = 28, padR = 16, padT = 16, padB = 28;
  const iw = W - padL - padR, ih = H - padT - padB;
  const xs = (i: number) => padL + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const ys = (v: number) => padT + ih - (v / max) * ih;
  const line = points.map((p, i) => `${i ? "L" : "M"}${xs(i).toFixed(1)},${ys(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${xs(points.length - 1).toFixed(1)},${padT + ih} L${xs(0).toFixed(1)},${padT + ih} Z`;
  const ticks = [0, max / 2, max];
  const color = strokeVar[tone];
  const gid = `g-${tone}-${W}`;
  const step = Math.ceil(points.length / maxLabels);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto max-h-[300px] w-full" role="img" aria-label={`Trend: ${points.map((p) => `${p.label} ${p.value}`).join(", ")}`}>
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={ys(t)} y2={ys(t)} stroke="var(--rule)" strokeDasharray={t === 0 ? undefined : "3 4"} />
          <text x={padL - 8} y={ys(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-3)">{t}</text>
        </g>
      ))}
      {points.length > 1 ? <path d={area} fill={`url(#${gid})`} /> : null}
      {points.length > 1 ? <path d={line} fill="none" stroke={color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" /> : null}
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={xs(i)} cy={ys(p.value)} r={i === points.length - 1 ? 5 : 3.5} fill="var(--paper)" stroke={color} strokeWidth="2">
            <title>{`${p.label}: ${p.value}/${max}${p.note ? ` · ${p.note}` : ""}`}</title>
          </circle>
          {i === points.length - 1 || (i % step === 0 && points.length - 1 - i >= step) ? (
            <text x={xs(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--ink-3)">{p.label}</text>
          ) : null}
        </g>
      ))}
    </svg>
  );
}

/** Contribution-style grid: columns are weeks, rows Mon–Sun. */
export function ActivityGrid({ days }: { days: { key: string; n: number; future: boolean }[] }) {
  const weeks = Math.ceil(days.length / 7);
  const level = (n: number) => (n === 0 ? "bg-paper-3" : n === 1 ? "bg-mint/35" : n === 2 ? "bg-mint/60" : "bg-mint");
  return (
    <div className="flex gap-2">
      <div className="grid grid-rows-7 gap-[3px] pt-0 text-[10px] leading-none text-ink-3" aria-hidden>
        {["M", "", "W", "", "F", "", ""].map((d, i) => <span key={i} className="flex h-[13px] items-center">{d}</span>)}
      </div>
      <div className="grid flex-1 grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }} role="img" aria-label={`${days.filter((d) => d.n).length} active days`}>
        {days.map((d) => (
          <span key={d.key} title={d.future ? "" : `${d.key}: ${d.n} ${d.n === 1 ? "activity" : "activities"}`} className={cx("h-[13px] rounded-[3px]", d.future ? "bg-transparent" : level(d.n))} />
        ))}
      </div>
    </div>
  );
}

/** Horizontal bars, e.g. funnel or gap counts. */
export function BarList({ rows, max, tone = "lilac", format = (n) => String(n) }: { rows: { label: React.ReactNode; value: number; sub?: React.ReactNode }[]; max?: number; tone?: Tone; format?: (n: number) => string }) {
  const m = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className="t-small truncate">{r.label}</span>
            <span className="t-small t-num shrink-0 font-medium">{format(r.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-paper-3">
            <div className="h-full w-full origin-left rounded-full" style={{ transform: `scaleX(${r.value / m})`, background: strokeVar[tone] }} />
          </div>
          {r.sub ? <p className="t-meta mt-1">{r.sub}</p> : null}
        </li>
      ))}
    </ul>
  );
}

/** Tiny inline trend for table rows. */
export function Sparkline({ values, max, tone = "accent", width = 72, height = 22 }: { values: number[]; max: number; tone?: Tone; width?: number; height?: number }) {
  if (values.length < 2) return null;
  const xs = (i: number) => (i / (values.length - 1)) * (width - 4) + 2;
  const ys = (v: number) => height - 2 - (v / max) * (height - 4);
  return (
    <svg width={width} height={height} aria-hidden>
      <path d={values.map((v, i) => `${i ? "L" : "M"}${xs(i)},${ys(v)}`).join(" ")} fill="none" stroke={strokeVar[tone]} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={xs(values.length - 1)} cy={ys(values.at(-1)!)} r="2.5" fill={strokeVar[tone]} />
    </svg>
  );
}
