// Generates the voiceover clips with ElevenLabs and writes their durations for the composition.
// ELEVENLABS_API_KEY=... DANA_VOICE=... node vo.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const NARRATOR = "cjVigY5qzO86Huf0OWal"; // Eric: smooth, trustworthy
const DANA = process.env.DANA_VOICE ?? "21m00Tcm4TlvDq8ikWAM"; // the app's interviewer voice

export const LINES = [
  ["hook", NARRATOR, "You studied. You practiced. Then, in the real interview… one question you couldn't answer."],
  ["title", NARRATOR, "Gapcheck finds that gap, before the interviewer does."],
  ["persona", NARRATOR, "Pick one of five tracks, from SOC analyst to pen tester to software engineer. Each has its own interviewer, a pro with years in the field. And it starts with a conversation, not a quiz."],
  ["dana", DANA, "Hi Jordan, I'm Dana. I lead a security operations team. Tell me a bit about yourself."],
  ["adapt", NARRATOR, "Questions start easy, and adapt to how you're doing. Stuck? You get a hint, not a dead end."],
  ["report", NARRATOR, "Then a report that tells you exactly why you scored what you did, what a strong answer covers, and what to study next."],
  ["job", NARRATOR, "Applying somewhere real? Paste the job posting. Your interviewer asks that posting's own technical questions, and your report names your number one gap for that exact role."],
  ["prove", NARRATOR, "Prove it with hands-on tasks, graded line by line. Then meet Penn State alumni and faculty mentors who know that exact skill."],
  ["numbers", NARRATOR, "Four hundred eighty questions. Five tracks. Forty hands-on tasks."],
  ["close", NARRATOR, "Gapcheck. Free for students. Find your gap before the interviewer does."],
];

// ONLY=persona,job regenerates just those clips (keeps the others and their durations)
const only = process.env.ONLY?.split(",");
mkdirSync("public/vo", { recursive: true });
const durations = JSON.parse(readFileSync("src/vo.json", "utf8"));
for (const [id, voice, text] of LINES.filter(([id]) => !only || only.includes(id))) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true } }),
  });
  if (!res.ok) throw new Error(`${id}: ${res.status} ${await res.text()}`);
  const file = `public/vo/${id}.mp3`;
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  const sec = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());
  durations[id] = Math.round(sec * 100) / 100;
  console.log(id.padEnd(9), durations[id], "s");
}
writeFileSync("src/vo.json", JSON.stringify(durations, null, 2) + "\n");
