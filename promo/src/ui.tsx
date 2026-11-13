import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

/* Brand tokens (from the app's globals.css, light theme) */
export const C = {
  frame: "#eceef1",
  paper: "#ffffff",
  paper2: "#f5f6f8",
  paper3: "#eef0f3",
  ink: "#15171c",
  ink2: "#646a78",
  ink3: "#6b7180",
  rule: "#e7e9ed",
  accent: "#4f46c8",
  lilac: "#6a4fd0",
  lilacSoft: "#efeafe",
  sky: "#24679f",
  skySoft: "#e5f1fc",
  mint: "#1d7a4b",
  mintSoft: "#e3f6eb",
  peach: "#9a5b0c",
  peachSoft: "#fdf0df",
  rose: "#b03a48",
  roseSoft: "#fdebee",
  lemon: "#7d6500",
  lemonSoft: "#fbf5d6",
};
export const FONT = "'Inter Tight', 'Inter', system-ui, sans-serif";
export const shadow = "0 1px 2px rgb(16 18 24 / 0.04), 0 18px 48px rgb(16 18 24 / 0.08)";

/** Spring from 0 to 1 starting at `delay` frames. */
export function useIn(delay = 0, config: { damping?: number; stiffness?: number; mass?: number } = {}) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - delay, fps, config: { damping: 18, stiffness: 140, mass: 0.9, ...config } });
}

/** 0 → 1 as the scene ends (for exits), over `len` frames before `end`. */
export function useOut(end: number, len = 12) {
  const f = useCurrentFrame();
  return interpolate(f, [end - len, end], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
}

export const lerp = (t: number, a: number, b: number) => a + (b - a) * t;

/** Fade + rise entrance. */
export function Rise({ delay = 0, y = 24, children, style }: { delay?: number; y?: number; children: React.ReactNode; style?: React.CSSProperties }) {
  const t = useIn(delay);
  return <div style={{ opacity: t, transform: `translateY(${lerp(t, y, 0)}px)`, ...style }}>{children}</div>;
}

/** Scale-in pop (for chips, stamps). */
export function Pop({ delay = 0, children, style }: { delay?: number; children: React.ReactNode; style?: React.CSSProperties }) {
  const t = useIn(delay, { damping: 12, stiffness: 180 });
  return <div style={{ opacity: Math.min(1, t * 1.5), transform: `scale(${lerp(t, 0.6, 1)})`, ...style }}>{children}</div>;
}

/** Typewriter: reveals `text` from `delay` at `cps` characters per second. */
export function Type({ text, delay = 0, cps = 38, caret = true, style }: { text: string; delay?: number; cps?: number; caret?: boolean; style?: React.CSSProperties }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = Math.max(0, Math.floor(((f - delay) / fps) * cps));
  const done = n >= text.length;
  const blink = Math.floor(f / 15) % 2 === 0;
  return (
    <span style={style}>
      {text.slice(0, n)}
      {caret && !done && n > 0 ? <span style={{ opacity: blink ? 1 : 0, color: C.ink3 }}>▍</span> : null}
    </span>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: C.paper, borderRadius: 28, border: `1px solid ${C.rule}`, boxShadow: shadow, padding: 32, ...style }}>{children}</div>;
}

export function Pill({ children, bg = C.paper2, fg = C.ink, size = 20, style }: { children: React.ReactNode; bg?: string; fg?: string; size?: number; style?: React.CSSProperties }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, background: bg, color: fg, borderRadius: 999, padding: `${size * 0.35}px ${size * 0.8}px`, fontSize: size, fontWeight: 550, ...style }}>
      {children}
    </span>
  );
}

export function Avatar({ name, size = 72, bg = C.lilacSoft, fg = C.lilac }: { name: string; size?: number; bg?: string; fg?: string }) {
  return (
    <div style={{ width: size, height: size, borderRadius: 999, background: bg, color: fg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.42, fontWeight: 650, flexShrink: 0 }}>
      {name[0]}
    </div>
  );
}

/** Chat bubble; `me` = the candidate (dark, right). */
export function Bubble({ children, me = false, delay = 0, width = 760, tag }: { children: React.ReactNode; me?: boolean; delay?: number; width?: number; tag?: React.ReactNode }) {
  const t = useIn(delay);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: me ? "flex-end" : "flex-start", opacity: t, transform: `translateY(${lerp(t, 18, 0)}px) scale(${lerp(t, 0.96, 1)})`, transformOrigin: me ? "right bottom" : "left bottom" }}>
      {tag ? <div style={{ marginBottom: 8 }}>{tag}</div> : null}
      <div
        style={{
          maxWidth: width,
          background: me ? C.ink : C.paper,
          color: me ? C.paper : C.ink,
          borderRadius: 28,
          borderBottomRightRadius: me ? 8 : 28,
          borderBottomLeftRadius: me ? 28 : 8,
          padding: "20px 26px",
          fontSize: 30,
          lineHeight: 1.4,
          boxShadow: me ? "none" : shadow,
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Progress ring that fills to `value / max` from `delay`. */
export function Ring({ value, max, size = 220, stroke = 20, color = C.lilac, delay = 0, label }: { value: number; max: number; size?: number; stroke?: number; color?: string; delay?: number; label?: React.ReactNode }) {
  const t = useIn(delay, { damping: 26, stiffness: 60 });
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const shown = value * t;
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.paper3} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(shown / max) * circ} ${circ}`} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontVariantNumeric: "tabular-nums" }}>
        {label ?? (
          <span style={{ fontSize: size * 0.3, fontWeight: 650 }}>
            {Math.round(shown)}
            <span style={{ fontSize: size * 0.13, color: C.ink3 }}>/{max}</span>
          </span>
        )}
      </div>
    </div>
  );
}

/** Horizontal score bar that grows from the left. */
export function Bar({ value, max, color, delay = 0, width = 520 }: { value: number; max: number; color: string; delay?: number; width?: number }) {
  const t = useIn(delay, { damping: 24, stiffness: 70 });
  return (
    <div style={{ width, height: 14, borderRadius: 999, background: C.paper3, overflow: "hidden" }}>
      <div style={{ width: "100%", height: "100%", borderRadius: 999, background: color, transform: `scaleX(${(value / max) * t})`, transformOrigin: "left" }} />
    </div>
  );
}

export function Check({ on, size = 28 }: { on: boolean; size?: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: 999, background: on ? C.mintSoft : "transparent", border: on ? "none" : `2px solid ${C.rule}`, color: C.mint, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      {on ? (
        <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      ) : null}
    </span>
  );
}

/** The app's logo mark: four bars of different heights. */
export function Logo({ size = 120, grow = 1 }: { size?: number; grow?: number }) {
  const bars = [
    [5, 9, 15],
    [9.5, 6, 18],
    [14.5, 9, 15],
    [19, 11, 13],
  ];
  return (
    <div style={{ width: size, height: size, borderRadius: size * 0.3, background: C.ink, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round">
        {bars.map(([x, y1, y2], i) => {
          const mid = (y1 + y2) / 2;
          const g = Math.max(0, Math.min(1, grow * 1.6 - i * 0.2));
          return <line key={i} x1={x} x2={x} y1={mid - ((mid - y1) * g)} y2={mid + ((y2 - mid) * g)} />;
        })}
      </svg>
    </div>
  );
}

/** Small uppercase-free section label. */
export function Kicker({ children, color = C.lilac }: { children: React.ReactNode; color?: string }) {
  return <div style={{ fontSize: 26, fontWeight: 600, color }}>{children}</div>;
}
