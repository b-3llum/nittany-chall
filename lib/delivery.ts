/** Delivery stats from a candidate's answers: pace (voice only), filler words and answer length. Pure functions. */

const FILLERS = [/\bu+m+\b/gi, /\bu+h+\b/gi, /\ber+m*\b/gi, /\bhmm+\b/gi, /\byou know\b/gi, /\bi mean\b/gi, /\bbasically\b/gi, /\bkind of\b/gi, /\bsort of\b/gi, /\blike,/gi];

export const wordCount = (s: string) => (s.trim().match(/[\p{L}\p{N}'’-]+/gu) ?? []).length;

export function fillerCount(s: string) {
  return FILLERS.reduce((n, re) => n + (s.match(re)?.length ?? 0), 0);
}

export type AnswerStat = { words: number; fillers: number; ms?: number; voice: boolean };

export type Delivery = {
  answers: number;
  voiceAnswers: number;
  avgWords: number;
  shortest: number;
  longest: number;
  /** words per minute across voice answers with timing */
  wpm: number | null;
  fillersPerMin: number | null;
  fillers: number;
  /** filler words per 100 words (works for typed answers too) */
  fillerRate: number;
  tips: string[];
};

export function deliveryStats(answers: AnswerStat[]): Delivery | null {
  if (!answers.length) return null;
  const words = answers.map((a) => a.words);
  const timed = answers.filter((a) => a.voice && a.ms && a.ms > 1500);
  const voiceWords = timed.reduce((n, a) => n + a.words, 0);
  const voiceMin = timed.reduce((n, a) => n + a.ms!, 0) / 60_000;
  const fillers = answers.reduce((n, a) => n + a.fillers, 0);
  const totalWords = words.reduce((a, b) => a + b, 0);
  const wpm = voiceMin > 0 ? Math.round(voiceWords / voiceMin) : null;
  const fillersPerMin = voiceMin > 0 ? Math.round((timed.reduce((n, a) => n + a.fillers, 0) / voiceMin) * 10) / 10 : null;
  const avgWords = Math.round(totalWords / answers.length);
  const fillerRate = totalWords ? Math.round((fillers / totalWords) * 1000) / 10 : 0;

  const tips: string[] = [];
  if (wpm != null && wpm > 175) tips.push("You spoke fast. Pause after your first sentence so the interviewer can follow your structure.");
  if (wpm != null && wpm < 95) tips.push("Your pace was slow. It's fine to think, but say your plan out loud first (\"I'd check three things…\").");
  if (fillerRate >= 4) tips.push("Lots of filler words. Replace \"um\" with a short silent pause; it sounds more confident.");
  if (avgWords < 35) tips.push("Your answers were short. Walk through your reasoning: what you'd check, why, and what you'd do next.");
  if (avgWords > 220) tips.push("Your answers ran long. Lead with the answer, then give one or two supporting details.");
  if (!tips.length) tips.push("Solid delivery. Keep leading with a clear first step and the reason for it.");

  return {
    answers: answers.length,
    voiceAnswers: answers.filter((a) => a.voice).length,
    avgWords,
    shortest: Math.min(...words),
    longest: Math.max(...words),
    wpm,
    fillersPerMin,
    fillers,
    fillerRate,
    tips,
  };
}

/** Where a pace sits on the 0..1 gauge (ideal band 120–170 wpm). */
export const paceBand = (wpm: number) => (wpm < 110 ? "slow" : wpm > 175 ? "fast" : "good");
