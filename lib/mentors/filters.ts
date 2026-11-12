/**
 * Mentor search filters, defined ONCE. URL parsing, serialization, the filter UI and matching all derive from this.
 * Pure module (no DB) so it can run on server and client.
 */

export type MentorFilters = {
  track?: string;
  gaps: string[]; // AND: mentor must cover every selected gap
  kinds: ("alum" | "faculty" | "volunteer")[]; // OR
  company?: string;
  available: boolean;
};

export const EMPTY_FILTERS: MentorFilters = { gaps: [], kinds: [], available: false };

export const KIND_LABEL = { alum: "Alumni", faculty: "Faculty & staff", volunteer: "Industry volunteers" } as const;

/** Keys that "Clear all" may remove (never the track: that's search context, like Airbnb's dates). */
export const CLEARABLE = ["gaps", "kinds", "company", "available"] as const;

export function parseFilters(sp: Record<string, string | string[] | undefined>): MentorFilters {
  const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? v.split(",") : []).map((s) => s.trim()).filter(Boolean);
  const kinds = list(sp.kind).filter((k): k is MentorFilters["kinds"][number] => k in KIND_LABEL);
  return {
    track: typeof sp.track === "string" && sp.track ? sp.track : undefined,
    gaps: [...new Set(list(sp.gap))].slice(0, 6),
    kinds: [...new Set(kinds)],
    company: typeof sp.company === "string" && sp.company.trim() ? sp.company.trim().slice(0, 80) : undefined,
    available: sp.available === "true",
  };
}

export function toSearchParams(f: MentorFilters): string {
  const p = new URLSearchParams();
  if (f.track) p.set("track", f.track);
  if (f.gaps.length) p.set("gap", f.gaps.join(","));
  if (f.kinds.length) p.set("kind", f.kinds.join(","));
  if (f.company) p.set("company", f.company);
  if (f.available) p.set("available", "true");
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function activeCount(f: MentorFilters) {
  return f.gaps.length + f.kinds.length + (f.company ? 1 : 0) + (f.available ? 1 : 0);
}

/* ───────── matching + ranking ───────── */

export type MentorCandidate = {
  userId: string;
  name: string;
  title: string;
  company: string;
  kind: "alum" | "faculty" | "volunteer";
  psuProgram: string | null;
  gradYear: number | null;
  linkedinUrl: string | null;
  bio: string | null;
  expertise: { trackId: string; gapKey: string }[];
  monthlyCap: number;
  loadThisMonth: number;
  responseMinutesAvg: number | null;
  ratingSum: number;
  ratingCount: number;
  approvedAt: Date;
};

export function matches(m: MentorCandidate, f: MentorFilters): boolean {
  if (f.track && !m.expertise.some((e) => e.trackId === f.track)) return false;
  if (f.gaps.length && !f.gaps.every((g) => m.expertise.some((e) => e.gapKey === g && (!f.track || e.trackId === f.track)))) return false;
  if (f.kinds.length && !f.kinds.includes(m.kind)) return false;
  if (f.company && !m.company.toLowerCase().includes(f.company.toLowerCase())) return false;
  if (f.available && m.loadThisMonth >= m.monthlyCap) return false;
  return true;
}

const RATING_PRIOR_N = 5;

export function score(m: MentorCandidate, wantedGaps: string[], now = new Date()) {
  const gapMatch = wantedGaps.length ? wantedGaps.filter((g) => m.expertise.some((e) => e.gapKey === g)).length / wantedGaps.length : 0.5;
  const responsiveness = m.responseMinutesAvg == null ? 0.5 : 1 / (1 + m.responseMinutesAvg / (24 * 60));
  const avg = m.ratingCount ? m.ratingSum / m.ratingCount / 5 : 0.6;
  const rating = (avg * m.ratingCount + 0.6 * RATING_PRIOR_N) / (m.ratingCount + RATING_PRIOR_N); // shrink toward neutral
  const capacity = Math.max(0, 1 - m.loadThisMonth / Math.max(1, m.monthlyCap));
  const isNew = now.getTime() - m.approvedAt.getTime() < 30 * 24 * 3600 * 1000 ? 1 : 0;
  return 0.45 * gapMatch + 0.2 * responsiveness + 0.15 * rating + 0.1 * capacity + 0.1 * isNew;
}

export type RankedMentor = MentorCandidate & { full: boolean; closeMatch: boolean };

/**
 * Filter → rank → fairness. Mentors at their monthly cap sink to the bottom (never overloaded).
 * If nothing matches, relax filters step by step and label results as close matches (no dead ends).
 */
export function searchMentors(all: MentorCandidate[], f: MentorFilters, forGap?: string, now = new Date()): { results: RankedMentor[]; relaxed: boolean } {
  const wanted = f.gaps.length ? f.gaps : forGap ? [forGap] : [];
  const rank = (list: MentorCandidate[], closeMatch: boolean): RankedMentor[] =>
    list
      .map((m) => ({ m, s: score(m, wanted, now), full: m.loadThisMonth >= m.monthlyCap }))
      .sort((a, b) => Number(a.full) - Number(b.full) || b.s - a.s || a.m.name.localeCompare(b.m.name))
      .map(({ m, full }) => ({ ...m, full, closeMatch }));

  const exact = all.filter((m) => matches(m, f));
  if (exact.length) return { results: rank(exact, false), relaxed: false };

  const relaxations: MentorFilters[] = [
    { ...f, company: undefined },
    { ...f, company: undefined, kinds: [] },
    { ...f, company: undefined, kinds: [], gaps: [] },
    { ...EMPTY_FILTERS, track: f.track },
  ];
  for (const r of relaxations) {
    const found = all.filter((m) => matches(m, r));
    if (found.length) return { results: rank(found, true), relaxed: true };
  }
  return { results: [], relaxed: false };
}
