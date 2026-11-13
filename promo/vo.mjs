// Generates the voiceover clips with ElevenLabs and writes their durations for the composition.
// ELEVENLABS_API_KEY=... DANA_VOICE=... node vo.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const NARRATOR = "cjVigY5qzO86Huf0OWal"; // Eric: smooth, trustworthy
const DANA = process.env.DANA_VOICE ?? "21m00Tcm4TlvDq8ikWAM"; // the app's interviewer voice

export const LINES = [
  ["hook", NARRATOR, "You studied. You practiced. Then, in the real interview… one question you couldn't answer."],
  ["title", NARRATOR, "Gapcheck finds that gap, before the interviewer does."],
  ["persona", NARRATOR, "Every track has its own interviewer, a professional with years in the field. It starts with a conversation, not a quiz."],
  ["dana", DANA, "Hi Jordan, I'm Dana. I lead a security operations team. Tell me a bit about yourself."],
  ["adapt", NARRATOR, "Questions start easy, and adapt to how you're doing. Stuck? You get a hint, not a dead end."],
  ["report", NARRATOR, "Then a report that tells you exactly why you scored what you did, what a strong answer covers, and what to study next."],
  ["personal", NARRATOR, "Add your resume, and it's reviewed like a recruiter would. Paste a real job posting, and Gapcheck researches the company and builds the interview around that role."],
  ["prove", NARRATOR, "Prove it with hands-on tasks, graded line by line. And meet Penn State mentors who know that exact skill."],
  ["numbers", NARRATOR, "Two hundred eighty-eight questions. Three tracks. Replies in about a second."],
  ["close", NARRATOR, "Gapcheck. Find your gap before the interviewer does."],
];

mkdirSync("public/vo", { recursive: true });
const durations = {};
for (const [id, voice, text] of LINES) {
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
