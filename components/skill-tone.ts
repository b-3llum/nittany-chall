import type { Tone } from "@/components/ui";
import { getTrack } from "@/lib/content/tracks";

const TONES: Tone[] = ["lilac", "sky", "peach", "mint", "rose", "lemon"];

/** Each skill keeps one pastel everywhere it appears. */
export const skillTone = (trackId: string, gap: string): Tone =>
  TONES[Math.max(0, Object.keys(getTrack(trackId)?.gaps ?? {}).indexOf(gap)) % TONES.length];
