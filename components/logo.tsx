import { BRAND } from "@/lib/brand";

/** The mark: four bars and one flat dot in the gap color (the Waveform idea at its smallest). */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={Math.round((size * 26) / 30)} viewBox="0 0 30 26" aria-hidden className="shrink-0">
      <g className="fill-accent">
        <rect x="0" y="8" width="4" height="10" rx="2" />
        <rect x="6" y="2" width="4" height="22" rx="2" />
        <rect x="20" y="4" width="4" height="18" rx="2" />
        <rect x="26" y="9" width="4" height="8" rx="2" />
      </g>
      <rect x="13" y="11" width="4" height="4" rx="2" className="fill-gap" />
    </svg>
  );
}

/** Mark plus name, as in the top bar. */
export function Wordmark({ size = 30 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5 font-display text-[22px] font-semibold tracking-[-0.01em]">
      <Logo size={size} />
      {BRAND.name}
    </span>
  );
}
