// Dev benchmark: simulates full interviews against real Gemini and prints latency, tags and length per turn.
// GEMINI_API_KEY=... npx tsx scripts/sim-interview.mts <model> <thinking: none|MINIMAL|LOW> [runs]
import { GoogleGenAI } from "@google/genai";
import { interviewerSystem, KICKOFF, END_MARKER } from "../lib/interview/prompts";
import { pickPlan } from "../lib/content/questions";
import { requireTrack } from "../lib/content/tracks";

const [model, thinking = "none", runsArg = "1"] = process.argv.slice(2);
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
const answers = [
  "I'd pull the auth logs for that account, check the source IP and geolocation, and look for failed attempts right before the success. If it looks bad I'd disable the account and escalate.",
  "Hmm, honestly I'm not sure about that one.",
  "I think you just, like, check the firewall and stuff.",
  "TCP is connection oriented with a handshake, UDP isn't, so for detection TCP gives you session state while UDP floods or DNS tunneling look different.",
  "I would look at it carefully and then report it.",
];

for (let run = 0; run < Number(runsArg); run++) {
  const track = requireTrack(run % 2 ? "software_engineering" : "cybersecurity");
  const plan = pickPlan(track.id, { n: 4, level: 2 });
  const system = interviewerSystem(track, "full", { experience: "few" }, plan, 2);
  const history: { role: "user" | "model"; parts: { text: string }[] }[] = [{ role: "user", parts: [{ text: KICKOFF }] }];
  const log: string[] = [];
  let ended = false;
  for (let turn = 0; turn < 10 && !ended; turn++) {
    const t0 = performance.now();
    let first = 0, text = "";
    try {
      const s = await ai.models.generateContentStream({
        model, contents: history,
        config: { systemInstruction: system, temperature: 0.7, ...(thinking !== "none" ? { thinkingConfig: { thinkingLevel: thinking as never } } : {}) },
      });
      for await (const c of s) if (c.text) { if (!first) first = performance.now() - t0; text += c.text; }
    } catch (e) { log.push(`ERR ${String((e as Error).message).slice(0, 80)}`); break; }
    const tags = [...text.matchAll(/\[\[Q(\d+)\]\]/g)].map((m) => m[1]).join(",");
    ended = text.includes(END_MARKER);
    const words = text.replace(/\[\[Q\d+\]\]/g, "").replace(END_MARKER, "").trim().split(/\s+/).length;
    log.push(`${Math.round(first)}ms tags[${tags}] ${words}w${ended ? " END" : ""} | ${text.replace(/\s+/g, " ").slice(0, 110)}`);
    history.push({ role: "model", parts: [{ text }] }, { role: "user", parts: [{ text: answers[turn % answers.length] }] });
  }
  console.log(`\n== ${model} thinking=${thinking} track=${track.id}`);
  for (const l of log) console.log("  " + l);
}
