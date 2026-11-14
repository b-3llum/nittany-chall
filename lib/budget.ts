/**
 * Daily spending guard for paid APIs: a ceiling no single abuser (or bug) can push the bill past.
 * Counts in memory per UTC day (one app process; a deploy resets the day's count). When a budget runs out the feature
 * answers "busy" until midnight UTC. AI_DISABLED=1 turns every paid call off at once (the kill switch).
 *
 * Defaults are sized for the pilot (~100+ full interviews a day); raise them with the env vars below.
 */
const LIMITS = {
  /** Gemini requests (interviewer turns, grading, drills, research; a grounded search counts 5): AI_DAILY_CALLS */
  ai: () => Number(process.env.AI_DAILY_CALLS) || 3000,
  /** Luminal requests: far cheaper, so a much higher ceiling (only a runaway guard): LUMINAL_DAILY_CALLS */
  luminal: () => Number(process.env.LUMINAL_DAILY_CALLS) || 60_000,
  /** ElevenLabs text-to-speech characters: TTS_DAILY_CHARS */
  tts: () => Number(process.env.TTS_DAILY_CHARS) || 300_000,
  /** ElevenLabs speech-to-text upload megabytes: STT_DAILY_MB */
  stt: () => (Number(process.env.STT_DAILY_MB) || 400) * 1024 * 1024,
};
export type Budget = keyof typeof LIMITS;

let day = "";
const used: Record<Budget, number> = { ai: 0, luminal: 0, tts: 0, stt: 0 };
const warned = new Set<Budget>();

export const aiDisabled = () => process.env.AI_DISABLED === "1";

/** Records `amount` against today's budget; false (and nothing recorded) when it would go over, or AI is switched off. */
export function spend(kind: Budget, amount = 1): boolean {
  if (aiDisabled()) return false;
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    used.ai = used.luminal = used.tts = used.stt = 0;
    warned.clear();
  }
  if (used[kind] + amount > LIMITS[kind]()) {
    if (!warned.has(kind)) console.warn(`[budget] daily ${kind} budget reached (${used[kind]}/${LIMITS[kind]()}); paused until 00:00 UTC`);
    warned.add(kind);
    return false;
  }
  used[kind] += amount;
  return true;
}

/** For the admin page: today's use per budget. */
export const budgetToday = () => (Object.keys(LIMITS) as Budget[]).map((k) => ({ kind: k, used: day === new Date().toISOString().slice(0, 10) ? used[k] : 0, limit: LIMITS[k]() }));
