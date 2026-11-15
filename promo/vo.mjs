// Generates the voiceover clips with ElevenLabs and writes their durations for the composition.
// ELEVENLABS_API_KEY=... DANA_VOICE=... node vo.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const NARRATOR = "cjVigY5qzO86Huf0OWal"; // Eric: smooth, trustworthy
const DANA = process.env.DANA_VOICE ?? "21m00Tcm4TlvDq8ikWAM"; // the app's interviewer voice

// the script lives in src/lines.json, shared with the captions of the vertical cut
export const LINES = JSON.parse(readFileSync(new URL("./src/lines.json", import.meta.url), "utf8")).map(([id, who, text]) => [id, who === "dana" ? DANA : NARRATOR, text]);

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
