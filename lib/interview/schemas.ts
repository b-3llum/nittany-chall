import { z } from "zod";

export const GapScore = z.object({
  gap: z.string().describe("competency key"),
  score: z.number().int().describe("1 = no real understanding, 3 = partial, 5 = interview-ready"),
  evidence: z.string().describe("short quote or paraphrase from the candidate"),
});

export const Review = z.object({
  q: z.number().int(),
  question: z.string(),
  you: z.string(),
  verdict: z.enum(["strong", "partial", "missed"]),
  points: z.array(z.object({ text: z.string(), hit: z.boolean() })),
  tip: z.string(),
});

export const Diagnosis = z.object({
  review: z.array(Review),
  primary_gap: z.string(),
  summary: z.string(),
  strengths: z.array(z.string()),
  gap_scores: z.array(GapScore),
  overall_readiness: z.number().int().describe("1-10"),
});
export type Diagnosis = z.infer<typeof Diagnosis>;

export const Grade = z.object({
  score: z.number().int().describe("0-10"),
  verdict: z.string(),
  got_right: z.array(z.string()),
  missed: z.array(z.string()),
  feedback: z.string(),
});
export type Grade = z.infer<typeof Grade>;

export const Drill = z.object({
  title: z.string(),
  scenario: z.string(),
  artifact: z.array(z.string()),
  task: z.string(),
  rubric: z.array(z.string()),
});
export type Drill = z.infer<typeof Drill>;

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));
