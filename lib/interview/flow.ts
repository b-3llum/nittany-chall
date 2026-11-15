/**
 * Interview flow v3: a deterministic "director" that reads the turns so far and tells the interviewer what to do
 * next. The interviewer (an LLM) stays free to react naturally, follow up or give a hint, but stage changes and
 * question choice come from here, so every interview has the same shape:
 *
 *   intro + warm-up (unscored) → background (behavioral / resume / job) → technical (adaptive) → close → end
 *
 * Each turn the interviewer may either follow up on the CURRENT item (within a small budget) or MOVE ON to `next`.
 * Pure functions only (no DB, no AI), so the flow is unit-testable.
 */
import behavioral from "@/content/questions/behavioral.json";
import { BANK, poolFor, type Question } from "@/lib/content/questions";
import type { TurnMeta } from "@/lib/db/schema";

export type Stage = "warmup" | "background" | "technical" | "close";
export type BackgroundQ = { id: string; q: string; covers: string[] };
export const BEHAVIORAL: BackgroundQ[] = behavioral;

type Turn = { speaker: "interviewer" | "candidate"; meta: TurnMeta | null };

export type FlowPlan = {
  mini: boolean;
  /** skills to cover, in order (one technical question each) */
  gaps: string[];
  /** questions after the warm-up (behavioral, resume or job based) */
  background: BackgroundQ[];
  /** 1 warm-up, 2 standard, 3 stretch: the level technical questions settle around */
  level: 1 | 2 | 3;
  /** question ids to avoid (asked in earlier interviews) */
  seen: string[];
  /** technical questions written for this interview (e.g. from a job posting): asked first on their skill */
  custom?: (Question & { topic?: string })[];
  /** internship screen: only the plain-English basics, and difficulty never climbs */
  internship?: boolean;
};

/**
 * In a job interview each posting question sits on its closest track skill, but the report should name the skill the
 * posting actually asks for (e.g. "Binary reverse engineering", not "Web Application Attacks"). Track skill → posting topic.
 */
export const postingTopics = (custom?: { gap: string; topic?: string }[]): Record<string, string> =>
  Object.fromEntries((custom ?? []).filter((c) => c.topic).map((c) => [c.gap, c.topic!]));

/** Follow-ups (including hints) allowed on one item before moving on. */
export const FOLLOWUPS: Record<Stage, number> = { warmup: 1, background: 1, technical: 2, close: 0 };
export const MAX_HINTS = 2;

export function flowState(turns: Turn[]) {
  const asked = turns.filter((t) => t.speaker === "interviewer");
  const technical = asked
    .filter((t) => t.meta?.opens && t.meta.stage === "technical" && t.meta.qid)
    .map((t) => ({ qid: t.meta!.qid!, gap: t.meta!.gap ?? "", level: t.meta!.level ?? 2 }));
  const background = asked.filter((t) => t.meta?.opens && t.meta.stage === "background" && t.meta.qid).map((t) => t.meta!.qid!);
  let followups = 0;
  let hints = 0;
  let current: TurnMeta | null = null;
  for (let i = asked.length - 1; i >= 0; i--) {
    const m = asked[i].meta;
    if (m?.opens) {
      current = m;
      break;
    }
    followups++;
    if (m?.hint) hints++;
  }
  return { started: asked.length > 0, technical, background, current, followups, hints };
}
export type FlowState = ReturnType<typeof flowState>;

export type Candidate = { label: "easier" | "same" | "harder"; q: Question };

/** Up to three questions on `gap` around `level`, preferring ones this person hasn't seen. */
export function candidatesFor(trackId: string, gap: string, level: number, avoid: Set<string>, first: boolean, internship = false): Candidate[] {
  const pool = poolFor(BANK[trackId]?.[gap] ?? [], internship);
  if (internship) {
    // basics only: any unseen one, in a stable order
    const q = [...pool].sort((a, b) => Number(avoid.has(a.id)) - Number(avoid.has(b.id)) || a.id.localeCompare(b.id))[0];
    return q ? [{ label: "same", q }] : [];
  }
  const pick = (lv: number, taken: Set<string>) =>
    [...pool].sort((a, b) => Number(avoid.has(a.id) || taken.has(a.id)) - Number(avoid.has(b.id) || taken.has(b.id)) || Math.abs(a.level - lv) - Math.abs(b.level - lv) || a.id.localeCompare(b.id))[0];
  if (first) {
    // the first technical question eases in: one basic question, no choice
    const q = pick(Math.max(1, level - 1), new Set());
    return q ? [{ label: "easier", q }] : [];
  }
  const out: Candidate[] = [];
  const taken = new Set<string>();
  for (const [label, lv] of [["same", level], ["easier", level - 1], ["harder", level + 1]] as const) {
    if (lv < 1 || lv > 3) continue;
    const q = pick(lv, taken);
    if (q && q.level === lv && !taken.has(q.id)) {
      out.push({ label, q });
      taken.add(q.id);
    }
  }
  if (!out.length) {
    const q = pick(level, taken);
    if (q) out.push({ label: "same", q });
  }
  return out.sort((a, b) => a.q.level - b.q.level);
}

export type Next =
  | { kind: "background"; q: BackgroundQ }
  | { kind: "technical"; candidates: Candidate[]; number: number; total: number; gap: string }
  | { kind: "close" }
  | { kind: "end" };

export type Brief =
  | { intro: true }
  | {
      intro: false;
      current: { stage: Stage; q: string; covers: string[] } | null;
      /** follow-ups (or hints) still allowed on the current item; 0 = must move on */
      followupsLeft: number;
      hintsLeft: number;
      next: Next;
    };

/** Level the next technical question should sit at, from the last one and how it went. */
export function nextLevel(lastLevel: number, lastScore?: number) {
  if (lastScore == null) return lastLevel;
  return Math.max(1, Math.min(3, lastLevel + (lastScore >= 4 ? 1 : lastScore <= 2 ? -1 : 0)));
}

export function nextBrief(state: FlowState, plan: FlowPlan, trackId: string, lastScore?: number): Brief {
  if (!state.started) return { intro: true };
  const after = upcoming(state, plan, trackId, lastScore);
  const cur = state.current;
  const stage = cur?.stage as Stage | undefined;
  const current = !cur || !stage ? null : { stage, q: describe(cur, plan, trackId), covers: coversOf(cur, plan, trackId) };
  const budget = stage ? (plan.mini && stage === "warmup" ? 0 : FOLLOWUPS[stage]) : 0;
  return {
    intro: false,
    current,
    followupsLeft: Math.max(0, budget - state.followups),
    hintsLeft: stage === "technical" ? Math.max(0, MAX_HINTS - state.hints) : 0,
    next: after,
  };
}

/** What comes after the current item. */
function upcoming(state: FlowState, plan: FlowPlan, trackId: string, lastScore?: number): Next {
  const stage = state.current?.stage ?? "warmup";
  if (stage === "close") return { kind: "end" };
  const doneTech = state.technical.length;
  // background questions come right after the warm-up, before any technical question
  if (doneTech === 0 && (stage === "warmup" || stage === "background")) {
    const bg = plan.background.find((b) => !state.background.includes(b.id));
    if (bg) return { kind: "background", q: bg };
  }
  if (doneTech < plan.gaps.length) {
    const gap = plan.gaps[doneTech];
    const avoid = new Set([...plan.seen, ...state.technical.map((t) => t.qid)]);
    // a question written for this interview (job posting) on this skill beats the bank
    const own = plan.custom?.find((q) => q.gap === gap && !avoid.has(q.id));
    if (own) return { kind: "technical", candidates: [{ label: "same", q: own }], number: doneTech + 1, total: plan.gaps.length, gap };
    const level = plan.internship ? 1 : doneTech === 0 ? plan.level : nextLevel(state.technical.at(-1)!.level, lastScore);
    // the director decides (the model was unreliable at picking difficulty): the closest fit to level, unseen first
    const all = candidatesFor(trackId, gap, level, avoid, doneTech === 0, plan.internship);
    const pick = all.find((c) => c.q.level === (doneTech === 0 ? all[0]?.q.level : level)) ?? all[0];
    return { kind: "technical", candidates: pick ? [pick] : [], number: doneTech + 1, total: plan.gaps.length, gap };
  }
  return plan.mini ? { kind: "end" } : { kind: "close" };
}
export type Opening = { stage: "warmup" } | { stage: "close" } | { stage: "background"; q: BackgroundQ } | { stage: "technical"; q: Question };

/** The planned next item as an opening ("end" when the next step is to finish). */
export function plannedOpening(brief: Brief): Opening | "end" | null {
  if (brief.intro) return { stage: "warmup" };
  const next = brief.next;
  if (next.kind === "background") return { stage: "background", q: next.q };
  if (next.kind === "technical") return next.candidates[0] ? { stage: "technical", q: next.candidates[0].q } : null;
  if (next.kind === "close") return { stage: "close" };
  return "end";
}

/**
 * Turns the interviewer's decision marker into an opening. [[NEXT]] means "I moved on" (to the director's planned
 * item); [[STAY]]/[[HINT]] mean a follow-up. Older id tags still work. Moves that aren't allowed are ignored.
 */
export function resolveOpening(brief: Brief, tag: { kind: string; id?: string }, trackId: string, custom?: Question[]): Opening | "end" | null {
  if (tag.kind === "STAY" || tag.kind === "HINT" || tag.kind === "X") return null;
  if (brief.intro) return tag.kind === "W" || tag.kind === "NEXT" ? { stage: "warmup" } : null;
  const planned = plannedOpening(brief);
  if (tag.kind === "NEXT") return planned;
  const next = brief.next;
  if (next.kind === "background" && tag.kind === "R") return planned;
  if (next.kind === "close" && tag.kind === "CLOSE") return planned;
  if (next.kind === "technical" && tag.kind === "Q" && next.candidates.length) {
    const q = questionIn(trackId, tag.id, custom);
    return { stage: "technical", q: q && q.gap === next.gap ? q : next.candidates[0].q };
  }
  return null;
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
/** Did a reply without a marker actually ask the planned next question? (word overlap with its text) */
export function looksLikeNext(reply: string, brief: Brief) {
  if (brief.intro) return true;
  const next = brief.next;
  const target = next.kind === "background" ? next.q.q : next.kind === "technical" ? (next.candidates[0]?.q.q ?? "") : next.kind === "close" ? "any questions for me about the role team" : "";
  const want = words(target);
  if (!want.size) return false;
  const got = words(reply);
  let hit = 0;
  for (const w of want) if (got.has(w)) hit++;
  return hit / want.size >= 0.4;
}

/** When the reply had no usable marker: move on if it had to, or if it clearly asked the next question. */
export function defaultOpening(brief: Brief, reply = ""): Opening | "end" | null {
  if (brief.intro) return { stage: "warmup" };
  if (brief.followupsLeft > 0 && !looksLikeNext(reply, brief)) return null;
  return plannedOpening(brief);
}
function describe(m: TurnMeta, plan: FlowPlan, trackId: string) {
  if (m.stage === "warmup") return "Tell me a bit about yourself.";
  if (m.stage === "close") return "Do you have any questions for me?";
  if (m.stage === "background") return plan.background.find((b) => b.id === m.qid)?.q ?? "";
  return questionIn(trackId, m.qid, plan.custom)?.q ?? "";
}
function coversOf(m: TurnMeta, plan: FlowPlan, trackId: string) {
  if (m.stage === "background") return plan.background.find((b) => b.id === m.qid)?.covers ?? [];
  if (m.stage === "technical") return questionIn(trackId, m.qid, plan.custom)?.covers ?? [];
  return [];
}
/** A technical question by id: this interview's own questions first, then the bank. */
export const questionIn = (trackId: string, id?: string, custom?: Question[]) =>
  id ? (custom?.find((q) => q.id === id) ?? Object.values(BANK[trackId] ?? {}).flat().find((q) => q.id === id)) : undefined;
