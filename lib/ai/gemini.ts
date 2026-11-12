import "server-only";
import { GoogleGenAI, type Content } from "@google/genai";
import { z } from "zod";

import { mockObject, mockStreamChat, mockText } from "./mock";

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** Deterministic fake AI for end-to-end tests. Never active in production builds. */
const MOCK = () => process.env.AI_MOCK === "1" && process.env.NODE_ENV !== "production";

/** Primary model first, then fallbacks used when a model is overloaded (503) or rate-limited (429). */
const MODELS = () => [
  process.env.GEMINI_MODEL ?? "gemini-3.5-flash",
  ...(process.env.GEMINI_FALLBACK_MODELS ?? "gemini-3.8-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",").map((s) => s.trim()).filter(Boolean),
];

const msg = (e: unknown) => String((e as Error)?.message ?? e);
/** Overloaded / rate-limited / transient: worth retrying. */
const transient = (e: unknown) => /\b(503|429|500|504|UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|overloaded|high demand)\b/i.test(msg(e));
/** Model doesn't exist for this API version: skip to the next model. */
const missing = (e: unknown) => /\b(404|NOT_FOUND)\b/.test(msg(e));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Tries the primary model twice (with a pause), then each fallback once. */
async function withFallback<T>(run: (model: string) => Promise<T>): Promise<T> {
  const models = [...new Set(MODELS())];
  const plan = [models[0], ...models];
  let last: unknown;
  for (let i = 0; i < plan.length; i++) {
    try {
      return await run(plan[i]);
    } catch (e) {
      last = e;
      if (!transient(e) && !missing(e)) throw e;
      console.warn(`[gemini] ${plan[i]} failed (${msg(e).slice(0, 80)}), trying ${plan[i + 1] ?? "nothing"}`);
      if (i === 0) await sleep(1200);
    }
  }
  throw new AIUnavailableError(msg(last));
}

export class AIUnavailableError extends Error {
  constructor(detail: string) {
    super(`AI service is busy: ${detail.slice(0, 200)}`);
    this.name = "AIUnavailableError";
  }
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
  if (MOCK()) return yield* mockStreamChat(system, history);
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
  if (MOCK()) return mockText();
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
  if (MOCK()) return mockObject(prompt, schema);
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
