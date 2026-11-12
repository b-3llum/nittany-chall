import "server-only";
import { GoogleGenAI, type Content } from "@google/genai";
import { z } from "zod";

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** Primary model first, then fallbacks used when a model is overloaded (503) or rate-limited (429). */
const MODELS = () => [
  process.env.GEMINI_MODEL ?? "gemini-3.5-flash",
  ...(process.env.GEMINI_FALLBACK_MODELS ?? "gemini-3.8-flash,gemini-flash-latest").split(",").map((s) => s.trim()).filter(Boolean),
];

const retryable = (e: unknown) => /\b(503|429|500|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand)\b/i.test(String((e as Error)?.message ?? e));

async function withFallback<T>(run: (model: string) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const model of [...new Set(MODELS())]) {
    try {
      return await run(model);
    } catch (e) {
      last = e;
      if (!retryable(e)) throw e;
      console.warn(`[gemini] ${model} unavailable, trying next model`);
    }
  }
  throw last;
}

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
  const stream = await withFallback((model) =>
    ai().models.generateContentStream({
      model,
      contents: toContents(history),
      config: { systemInstruction: system, temperature },
    }),
  );
  for await (const chunk of stream) if (chunk.text) yield chunk.text;
}

export async function generateText(system: string, prompt: string, temperature = 0.7) {
  const res = await withFallback((model) =>
    ai().models.generateContent({ model, contents: prompt, config: { systemInstruction: system, temperature } }),
  );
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
    const res = await withFallback((model) =>
      ai().models.generateContent({
        model,
        contents: attempt === 0 ? prompt : `${prompt}\n\nReturn ONLY valid JSON matching the schema.`,
        config: {
          systemInstruction: system,
          temperature,
          responseMimeType: "application/json",
          responseJsonSchema: z.toJSONSchema(schema),
        },
      }),
    );
    try {
      return schema.parse(JSON.parse(res.text ?? ""));
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error(`AI returned invalid JSON: ${String(lastError)}`);
}
