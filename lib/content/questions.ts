import { z } from "zod";
import cybersecurity from "@/content/questions/cybersecurity.json";
import softwareEngineering from "@/content/questions/software_engineering.json";
import dataScience from "@/content/questions/data_science.json";
import securityEngineering from "@/content/questions/security_engineering.json";
import offensiveSecurity from "@/content/questions/offensive_security.json";
import aiMl from "@/content/questions/ai_ml.json";
import cloudDevops from "@/content/questions/cloud_devops.json";
import finance from "@/content/questions/finance.json";
import itSupport from "@/content/questions/it_support.json";
import supplyChain from "@/content/questions/supply_chain.json";

/**
 * Interview question bank. Each question has a difficulty level (1 warm-up, 2 standard, 3 stretch), the points a
 * strong answer covers (used for model answers in the report), and optionally an artifact shown on the candidate's
 * screen (code, logs, headers) while it's being discussed.
 */
const Question = z.object({
  id: z.string(),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  q: z.string(),
  covers: z.array(z.string()).min(2),
  artifact: z.array(z.string()).optional(),
});
export type Question = z.infer<typeof Question> & { gap: string };

const Bank = z.record(z.string(), z.array(Question).min(1));

const RAW: Record<string, unknown> = { cybersecurity, software_engineering: softwareEngineering, data_science: dataScience, security_engineering: securityEngineering, offensive_security: offensiveSecurity, ai_ml: aiMl, cloud_devops: cloudDevops, finance, it_support: itSupport, supply_chain: supplyChain };

export const BANK: Record<string, Record<string, Question[]>> = Object.fromEntries(
  Object.entries(RAW).map(([track, raw]) => [
    track,
    Object.fromEntries(Object.entries(Bank.parse(raw)).map(([gap, qs]) => [gap, qs.map((q) => ({ ...q, gap }))])),
  ]),
);

export function questionById(trackId: string, id: string): Question | undefined {
  for (const qs of Object.values(BANK[trackId] ?? {})) {
    const q = qs.find((x) => x.id === id);
    if (q) return q;
  }
}

export { LENGTHS, LEVELS, type Level } from "./interview-options";
import type { Level } from "./interview-options";

function shuffle<T>(a: T[], rand: () => number) {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Picks `n` questions on different skills: the focus skill first (if any), preferring the chosen level and questions
 * this person hasn't seen. Includes at least one on-screen artifact question when the interview has 3+ questions.
 */
export function pickPlan(
  trackId: string,
  opts: { n: number; level: Level; focus?: string | null; seen?: Iterable<string> },
  rand: () => number = Math.random,
): Question[] {
  const bank = BANK[trackId];
  if (!bank) return [];
  const seen = new Set(opts.seen ?? []);
  const gaps = shuffle(Object.keys(bank), rand);
  if (opts.focus && bank[opts.focus]) gaps.sort((a, b) => Number(b === opts.focus) - Number(a === opts.focus));
  const chosenGaps = gaps.slice(0, Math.min(opts.n, gaps.length));

  const score = (q: Question) => (seen.has(q.id) ? 10 : 0) + Math.abs(q.level - opts.level) * 2 + rand();
  const plan = chosenGaps.map((g) => [...bank[g]].sort((a, b) => score(a) - score(b))[0]);

  if (opts.n >= 3 && !plan.some((q) => q.artifact)) {
    // swap the last non-focus pick for an artifact question on the same skill, if one exists
    for (let i = plan.length - 1; i >= (opts.focus ? 1 : 0); i--) {
      const alt = bank[plan[i].gap].filter((q) => q.artifact).sort((a, b) => score(a) - score(b))[0];
      if (alt) {
        plan[i] = alt;
        break;
      }
    }
  }
  return plan;
}
