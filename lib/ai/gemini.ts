import "server-only";
import { GoogleGenAI, type Content } from "@google/genai";
import { z } from "zod";

export type ChatMessage = { role: "user" | "assistant"; content: string };

const MODEL = () => process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

let client: GoogleGenAI | undefined;
function ai() {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

const toContents = (history: ChatMessage[]): Content[] =>
  history.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));

/** Streams the next assistant turn as text chunks. */
export async function* streamChat(system: string, history: ChatMessage[], temperature = 0.8) {
  const stream = await ai().models.generateContentStream({
    model: MODEL(),
    contents: toContents(history),
    config: { systemInstruction: system, temperature },
  });
  for await (const chunk of stream) if (chunk.text) yield chunk.text;
}

export async function generateText(system: string, prompt: string, temperature = 0.7) {
  const res = await ai().models.generateContent({
    model: MODEL(),
    contents: prompt,
    config: { systemInstruction: system, temperature },
  });
  return (res.text ?? "").trim();
}

/** JSON output validated with Zod; retries once on invalid output. */
export async function generateObject<T extends z.ZodType>(
  system: string,
  prompt: string,
  schema: T,
  temperature = 0.2,
): Promise<z.infer<T>> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await ai().models.generateContent({
      model: MODEL(),
      contents: attempt === 0 ? prompt : `${prompt}\n\nReturn ONLY valid JSON matching the schema.`,
      config: {
        systemInstruction: system,
        temperature,
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(schema),
      },
    });
    try {
      return schema.parse(JSON.parse(res.text ?? ""));
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error(`AI returned invalid JSON: ${String(lastError)}`);
}
