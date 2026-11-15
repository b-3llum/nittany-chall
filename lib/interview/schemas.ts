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

const Feedback = z.object({ good: z.array(z.string()), improve: z.array(z.string()) });

export const Diagnosis = z.object({
  review: z.array(Review),
  pitch: Feedback.describe("the unscored warm-up ('tell me about yourself'): 1-2 things that worked, 1-2 to improve; empty arrays if there was none"),
  story: Feedback.describe("the background/experience question: same format; empty arrays if there was none"),
  study: z.array(z.object({ topic: z.string(), why: z.string() })).describe("3-5 specific things to look into next, from what they missed"),
  primary_gap: z.string(),
  summary: z.string(),
  strengths: z.array(z.string()),
  gap_scores: z.array(GapScore),
  overall_readiness: z.number().int().describe("1-10"),
  readiness_why: z.string().describe("2 sentences on what set the score: answers that pulled it up and down"),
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

/** The live note-taker's read on one answered question (written in the background during the call). */
export const AnswerNote = z.object({
  attempt: z.boolean().optional().describe("false when the candidate only asked for clarification or to skip, with no answer yet"),
  verdict: z.enum(["strong", "partial", "missed"]),
  hit: z.array(z.string()).describe("key points the candidate clearly covered, copied from the list"),
  missed: z.array(z.string()).describe("key points not covered, copied from the list"),
  score: z.number().int().describe("1 = no real understanding, 3 = partial, 5 = interview-ready"),
  evidence: z.string().describe("the candidate's most telling words, quoted or closely paraphrased, under 20 words"),
});
export type AnswerNote = z.infer<typeof AnswerNote>;

export const clamp =(n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));
