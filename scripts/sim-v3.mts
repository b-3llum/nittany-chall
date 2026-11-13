// Dev check for interview flow v3 against the real model: an AI "student" answers, the real director + interviewer
// prompt run each turn, and every turn prints stage, tags, level, hints, latency and the reply.
// GEMINI_API_KEY=... npx tsx scripts/sim-v3.mts [track] [mini|full] [student: strong|weak]
import { GoogleGenAI } from "@google/genai";
import { BANK, pickPlan } from "../lib/content/questions";
import { requireTrack } from "../lib/content/tracks";
import type { TurnMeta } from "../lib/db/schema";
import { BEHAVIORAL, defaultOpening, flowState, nextBrief, resolveOpening, type FlowPlan, type Opening } from "../lib/interview/flow";
import { interviewerSystemV3, KICKOFF, parseInterviewer } from "../lib/interview/prompts";

const [trackId = "cybersecurity", mode = "full", kind = "weak"] = process.argv.slice(2);
const MODEL = process.env.SIM_MODEL ?? "gemini-3.5-flash-lite";
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
const track = requireTrack(trackId);
const mini = mode === "mini";
const gaps = pickPlan(trackId, { n: mini ? 2 : 4, level: 2 }).map((q) => q.gap);
const plan: FlowPlan = { mini, gaps, background: mini ? [] : [BEHAVIORAL[0]], level: 2, seen: [] };

const student =
  kind === "strong"
    ? `You are Jordan, a confident 4th-year Penn State student in ${track.name} who interned last summer. Answer like a strong candidate: specific, structured, 3-5 sentences.`
    : `You are Sam, a slightly nervous 3rd-year Penn State IST student. You know basics but not much hands-on detail. Answer in 2-4 spoken sentences; when you don't know, say so honestly or guess vaguely. If given a hint, use it to improve your answer a bit.`;

type Turn = { speaker: "interviewer" | "candidate"; text: string; meta: TurnMeta | null };
const turns: Turn[] = [];
const hist = () => turns.map((t) => ({ role: t.speaker === "interviewer" ? "model" : "user", parts: [{ text: t.text }] }));

async function stream(model: string, system: string, contents: { role: string; parts: { text: string }[] }[]) {
  const t0 = performance.now();
  let first = 0;
  let text = "";
  const thinking = /lite/.test(model) ? {} : { thinkingConfig: { thinkingLevel: "MINIMAL" as never } };
  const s = await ai.models.generateContentStream({ model, contents, config: { systemInstruction: system, temperature: 0.7, ...thinking } });
  for await (const c of s) if (c.text) { if (!first) first = performance.now() - t0; text += c.text; }
  return { text, first: Math.round(first) };
}

for (let i = 0; i < 20; i++) {
  const state = flowState(turns);
  const brief = nextBrief(state, plan, trackId);
  const system = interviewerSystemV3(track, brief, { mini, total: gaps.length, firstName: kind === "strong" ? "Jordan" : "Sam" });
  const { text, first } = await stream(MODEL, system, [{ role: "user", parts: [{ text: KICKOFF }] }, ...hist()]);
  // same parsing and acceptance rules as the server
  let clean = "";
  let ended = false;
  const tags: string[] = [];
  let opening: Opening | null = null;
  let hint = false;
  let stayed = false;
  for await (const p of parseInterviewer((async function* () { yield text; })(), () => (ended = true))) {
    if ("text" in p) clean += p.text;
    else if ("tag" in p) {
      tags.push("id" in p.tag ? `${p.tag.kind}:${p.tag.id}` : p.tag.kind);
      if (p.tag.kind === "HINT") hint = true;
      if (p.tag.kind === "HINT" || p.tag.kind === "STAY") stayed = true;
      else if (!opening && !ended) {
        const o = resolveOpening(brief, p.tag, trackId);
        if (o === "end") ended = true;
        else opening = o;
      }
    }
  }
  if (!opening && !ended && !(stayed && !brief.intro && brief.followupsLeft > 0)) {
    const d = defaultOpening(brief, clean);
    if (d === "end") ended = true;
    else if (d) { opening = d; tags.push("(auto)"); }
  }
  const o = opening as Opening | null;
  let meta: TurnMeta | null = o
    ? { stage: o.stage, opens: true, ...(o.stage === "technical" ? { qid: o.q.id, gap: o.q.gap, level: o.q.level, q: state.technical.length + 1 } : o.stage === "background" ? { qid: o.q.id } : {}) }
    : null;
  if (hint) meta = { ...(meta ?? {}), hint: true };  const expected = brief.intro ? "intro" : `${brief.next.kind}${brief.next.kind === "technical" ? ` #${brief.next.number} [${brief.next.candidates.map((c) => `${c.label}:L${c.q.level}`).join(" ")}]` : ""} followups left ${brief.followupsLeft}`;
  console.log(`\n#${i} ${first}ms  director: ${expected}`);
  console.log(`   tags: ${tags.join(", ") || "-"} → ${meta?.stage ?? "follow-up"}${meta?.level ? ` L${meta.level}` : ""}${meta?.hint ? " +hint" : ""}`);
  console.log(`   ${clean.replace(/\s+/g, " ").slice(0, 400)}`);
  turns.push({ speaker: "interviewer", text: clean, meta });
  if (ended) break;
  const ans = await stream("gemini-3.5-flash-lite", student + " Reply with only what you'd say out loud.", turns.map((t) => ({ role: t.speaker === "interviewer" ? "user" : "model", parts: [{ text: t.text }] })));
  console.log(`   STUDENT: ${ans.text.replace(/\s+/g, " ").slice(0, 220)}`);
  turns.push({ speaker: "candidate", text: ans.text.trim(), meta: null });
}
console.log(`\nquestions asked: ${turns.filter((t) => t.meta?.stage === "technical" && t.meta.opens).map((t) => `${t.meta!.qid}(L${t.meta!.level})`).join(" → ")}`);
void BANK;
