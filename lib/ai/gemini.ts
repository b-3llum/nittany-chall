import "server-only";
import { GoogleGenAI, type Content, type GenerateContentConfig } from "@google/genai";
import { z } from "zod";

import { mockObject, mockStreamChat, mockText } from "./mock";

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** Deterministic fake AI for end-to-end tests. Never active in production builds. */
const MOCK = () => process.env.AI_MOCK === "1" && process.env.NODE_ENV !== "production";

const list = (v: string | undefined, fallback: string) =>
  (v ?? fallback)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Two model chains:
 * - chat: the live interviewer. Speed matters most (a person is waiting on a call), so a "lite" model that answers in
 *   ~0.5s goes first. Larger models are used with minimal thinking only when the lite ones are unavailable.
 * - work: diagnosis, grading, drills. Quality matters more than a second of latency.
 */
const CHAINS = {
  chat: () => list(process.env.GEMINI_CHAT_MODELS, "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash"),
  work: () => [process.env.GEMINI_MODEL ?? "gemini-3.5-flash", ...list(process.env.GEMINI_FALLBACK_MODELS, "gemini-3.5-flash-lite,gemini-3.1-flash-lite")],
};
type Chain = keyof typeof CHAINS;

const msg = (e: unknown) => String((e as Error)?.message ?? e);
/** Overloaded / rate-limited / timed out: try another model. */
const transient = (e: unknown) => /\b(503|429|500|504|UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|overloaded|high demand|timed out|aborted)\b/i.test(msg(e));
/** Model doesn't exist for this API version: skip it. */
const missing = (e: unknown) => /\b(404|NOT_FOUND)\b/.test(msg(e));

/**
 * Models that just failed are skipped until they recover, so one exhausted quota doesn't add a failed round trip to
 * every request. Quota errors carry Google's own retry delay ("retry in 4h10m"), which is used when present.
 */
const cooling = new Map<string, number>();
function retryAfterMs(e: unknown) {
  const m = /retry in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i.exec(msg(e));
  if (!m || !(m[1] || m[2] || m[3])) return null;
  return ((Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 1000;
}
function coolDown(model: string, e: unknown) {
  const ms = /\b(429|RESOURCE_EXHAUSTED)\b/.test(msg(e)) ? (retryAfterMs(e) ?? 60_000) : missing(e) ? 3_600_000 : 20_000;
  cooling.set(model, Date.now() + Math.min(ms, 6 * 3_600_000));
}
/** Healthy models in chain order; if every model is cooling, the one that recovers first is still tried. */
function order(chain: Chain) {
  const models = [...new Set(CHAINS[chain]())];
  const now = Date.now();
  const ready = models.filter((m) => (cooling.get(m) ?? 0) <= now);
  if (ready.length) return ready;
  return [...models].sort((a, b) => cooling.get(a)! - cooling.get(b)!).slice(0, 1);
}

export class AIUnavailableError extends Error {
  constructor(detail: string) {
    super(`AI service is busy: ${detail.slice(0, 200)}`);
    this.name = "AIUnavailableError";
  }
}

async function withFallback<T>(chain: Chain, run: (model: string) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const model of order(chain)) {
    try {
      return await run(model);
    } catch (e) {
      last = e;
      if (!transient(e) && !missing(e)) throw e;
      coolDown(model, e);
      console.warn(`[gemini] ${model} unavailable (${msg(e).replace(/\s+/g, " ").slice(0, 120)})`);
    }
  }
  throw new AIUnavailableError(msg(last));
}

let client: GoogleGenAI | undefined;
function ai() {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

const toContents = (history: ChatMessage[]): Content[] =>
  history.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));

/** Lite models don't think; larger ones think as little as possible on a live call. */
const chatThinking = (model: string): GenerateContentConfig => (/lite/.test(model) ? {} : { thinkingConfig: { thinkingLevel: "MINIMAL" as never } });

/** No first words within this time: give up on that model and try the next one. */
const FIRST_TOKEN_MS = 6000;

/**
 * Streams the next assistant turn as text chunks. A model is only committed to once its first words arrive, so a
 * stalled or overloaded model costs at most FIRST_TOKEN_MS before the next one takes over.
 */
export async function* streamChat(system: string, history: ChatMessage[], temperature = 0.7) {
  if (MOCK()) return yield* mockStreamChat(system, history);
  const t0 = Date.now();
  const { model, first, rest } = await withFallback("chat", async (model) => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(new Error("timed out waiting for first token")), FIRST_TOKEN_MS);
    try {
      const stream = await ai().models.generateContentStream({
        model,
        contents: toContents(history),
        config: { systemInstruction: system, temperature, maxOutputTokens: 1024, abortSignal: abort.signal, ...chatThinking(model) },
      });
      const it = stream[Symbol.asyncIterator]();
      for (;;) {
        const r = await it.next();
        if (r.done) return { model, first: "", rest: it };
        if (r.value.text) return { model, first: r.value.text, rest: it };
      }
    } catch (e) {
      throw abort.signal.aborted ? new Error(`${model} timed out waiting for first token`) : e;
    } finally {
      clearTimeout(timer);
    }
  });
  console.info(`[gemini] chat ${model} first words in ${Date.now() - t0}ms`);
  if (first) yield first;
  for (;;) {
    const r = await rest.next();
    if (r.done) break;
    if (r.value.text) yield r.value.text;
  }
}

/** Upper bound for one non-streamed call before moving to the next model (a healthy diagnosis takes ~7s). */
const WORK_TIMEOUT_MS = 25_000;
const timed = <T>(p: Promise<T>, ms: number, label: string) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${label} timed out`)), ms))]);

export async function generateText(system: string, prompt: string, temperature = 0.7) {
  if (MOCK()) return mockText();
  const res = await withFallback("work", (model) =>
    timed(ai().models.generateContent({ model, contents: prompt, config: { systemInstruction: system, temperature } }), WORK_TIMEOUT_MS, model),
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
    const res = await withFallback("work", (model) =>
      timed(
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
        WORK_TIMEOUT_MS,
        model,
      ),
    );
    try {
      return schema.parse(JSON.parse(res.text ?? ""));
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error(`AI returned invalid JSON: ${String(lastError)}`);
}
