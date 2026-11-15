// Re-grades exported interviews with the CURRENT grading prompts (real Gemini), to check scoring changes before they
// reach users. Reads JSON lines of {track, settings, turns} (exported read-only from the database); writes nothing.
//   GEMINI_API_KEY=... npx tsx scripts/regrade.mts sessions.jsonl
import { readFileSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { questionById } from "../lib/content/questions";
import { requireTrack } from "../lib/content/tracks";
import type { SessionSettings, TurnMeta } from "../lib/db/schema";
import { combineDiagnoses, readinessFrom } from "../lib/interview/panel";
import { cleanTags, diagnosisPrompt, DIAGNOSIS_SYSTEM, INTERN_BAR } from "../lib/interview/prompts";
import { Diagnosis } from "../lib/interview/schemas";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
const MODEL = process.env.REGRADE_MODEL ?? "gemini-3.5-flash";
type Row = { track: string; settings: SessionSettings | null; turns: { speaker: "interviewer" | "candidate"; text: string; meta: TurnMeta | null }[] };

for (const line of readFileSync(process.argv[2], "utf8").split(/\r?\n/).filter((l) => l.trim().startsWith("{"))) {
  const s = JSON.parse(line.replace(/^﻿/, "")) as Row;
  const track = requireTrack(s.track);
  const settings = typeof s.settings === "string" ? JSON.parse(s.settings) : s.settings;
  const turns = typeof s.turns === "string" ? JSON.parse(s.turns) : s.turns;
  // same shape as runDiagnosis: interviewer turns that open a question get a [Qn] prefix
  const history = turns.map((t: Row["turns"][number]) => ({
    role: t.speaker === "interviewer" ? ("assistant" as const) : ("user" as const),
    content: t.speaker === "interviewer" && t.meta?.q ? `[Q${t.meta.q}] ${cleanTags(t.text)}` : cleanTags(t.text),
  }));
  const plan = (settings?.plan ?? []).map((id: string) => questionById(s.track, id)).filter(Boolean);
  const prompt =
    diagnosisPrompt(track, history, plan, []) +
    (settings?.job ? `\n\nThey practiced for a real posting: "${settings.job.title}" at ${settings.job.company}. In the summary, say how ready they are for that role specifically.` : "") +
    (settings?.style === "internship" ? `\n\n${INTERN_BAR}` : "");
  const members = await Promise.all(
    [0.2, 0.45, 0.7].map(async (temperature) => {
      const res = await ai.models.generateContent({
        model: MODEL,
        contents: prompt,
        config: { systemInstruction: DIAGNOSIS_SYSTEM, temperature, responseMimeType: "application/json", responseJsonSchema: z.toJSONSchema(Diagnosis) },
      });
      return Diagnosis.parse(JSON.parse(res.text ?? "{}"));
    }),
  );
  const d = combineDiagnoses(members);
  const scores = d.gap_scores.filter((g) => g.gap in track.gaps).map((g) => Math.max(1, Math.min(5, g.score)));
  console.log(`\n=== ${track.role} · ${settings?.style ?? "standard"}${settings?.job ? ` · ${settings.job.title}` : ""}`);
  console.log(`graders' judgment ${members.map((m) => m.overall_readiness).join("/")} → median ${d.overall_readiness}; skill scores ${scores.join(", ")} → readiness ${readinessFrom(scores, d.overall_readiness)}/10`);
  for (const r of d.review) console.log(`  Q${r.q} ${r.verdict.padEnd(7)} ${r.question.slice(0, 90)}`);
  console.log(`  why: ${d.readiness_why.slice(0, 300)}`);
}
