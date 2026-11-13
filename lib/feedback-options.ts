export const BEST_OPTIONS = [
  { value: "interview", label: "The interview itself" },
  { value: "gap", label: "Finding my #1 gap" },
  { value: "model_answers", label: "Model answers" },
  { value: "delivery", label: "Delivery coach" },
  { value: "exercise", label: "Hands-on exercise" },
  { value: "mentors", label: "Mentors" },
] as const;

export const bestLabel = (v: string | null) => BEST_OPTIONS.find((o) => o.value === v)?.label ?? "—";

/** Net Promoter Score from 0-10 answers: % promoters (9-10) minus % detractors (0-6). */
export function nps(scores: number[]) {
  if (!scores.length) return null;
  const p = scores.filter((s) => s >= 9).length;
  const d = scores.filter((s) => s <= 6).length;
  return Math.round(((p - d) / scores.length) * 100);
}
