import type { Diagnosis, Grade } from "./schemas";

/** Median that rounds to an integer (scores are integers). */
export function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
}

/** The member whose number is closest to the panel's median (first one wins ties), used for the written parts. */
function anchor<T>(members: T[], value: (m: T) => number) {
  const mid = median(members.map(value));
  return members.reduce((best, m) => (Math.abs(value(m) - mid) < Math.abs(value(best) - mid) ? m : best), members[0]);
}

/**
 * Combines independent diagnoses into one. Numbers use the median, so one harsh or generous grader can't swing the
 * result; the words come from the grader closest to that median, so text and numbers stay consistent.
 */
export function combineDiagnoses(members: Diagnosis[]): Diagnosis {
  if (members.length === 1) return members[0];
  const lead = anchor(members, (m) => m.overall_readiness);
  const gaps = [...new Set(members.flatMap((m) => m.gap_scores.map((g) => g.gap)))];
  const gap_scores = gaps.map((gap) => {
    const scored = members.flatMap((m) => m.gap_scores.filter((g) => g.gap === gap));
    const score = median(scored.map((g) => g.score));
    const near = scored.reduce((b, g) => (Math.abs(g.score - score) < Math.abs(b.score - score) ? g : b), scored[0]);
    return { gap, score, evidence: near.evidence };
  });
  // weakest by median; ties go to the gap most graders named as primary
  const votes = (gap: string) => members.filter((m) => m.primary_gap === gap).length;
  const primary_gap = gap_scores.length
    ? [...gap_scores].sort((a, b) => a.score - b.score || votes(b.gap) - votes(a.gap))[0].gap
    : lead.primary_gap;
  // the question-by-question review must cover every question: take the most complete one (the lead wins ties)
  const longest = Math.max(...members.map((m) => m.review.length));
  const review = lead.review.length === longest ? lead.review : members.find((m) => m.review.length === longest)!.review;
  return { ...lead, review, gap_scores, primary_gap, overall_readiness: median(members.map((m) => m.overall_readiness)) };
}

/**
 * Readiness follows from the answers: the average skill score (1-5) maps onto 1-10 (5 → 10, 4 → 8, 3 → 5, 2 → 3,
 * 1 → 1: mostly-partial answers land mid-scale), and the graders' overall judgment can only move it one point either
 * way. Keeps the number honest and explainable ("3 of 4 answers solid") instead of a gut call that ran systematically
 * low. Checked against real interviews with scripts/regrade.mts.
 */
export function readinessFrom(skillScores: number[], judged: number) {
  const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));
  if (!skillScores.length) return clamp(judged, 1, 10);
  const avg = skillScores.reduce((s, x) => s + x, 0) / skillScores.length;
  const base = clamp(2.25 * avg - 1.5, 1, 10);
  return clamp(judged, Math.max(1, base - 1), Math.min(10, base + 1));
}

/** Same idea for exercise grades: median score, words from the closest grader. */
export function combineGrades(members: Grade[]): Grade {
  if (members.length === 1) return members[0];
  const score = median(members.map((g) => g.score));
  return { ...anchor(members, (g) => g.score), score };
}
