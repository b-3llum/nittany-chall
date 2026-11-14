import "server-only";
import { GoogleGenAI, type Content, type GenerateContentConfig } from "@google/genai";
import { z } from "zod";

import { aiDisabled, spend } from "@/lib/budget";
import { mockObject, mockStreamChat, mockText } from "./mock";
import { complete, luminalConfigured, streamComplete } from "./openai-compat";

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
 * - chat: the live interviewer. The main model with minimal thinking (first words in ~0.7-1.3s, noticeably more natural
 *   follow-ups than lite); lite models take over if it's slow or unavailable.
 * - work: diagnosis, grading, drills. Quality matters more than a second of latency.
 */
/** "luminal" in a chain means the configured Luminal model (OpenAI-compatible API); it is skipped until configured. */
const LUMINAL = "luminal";
const CHAINS = {
  // Luminal last: keeps the interviewer talking if Gemini's quota or spend cap runs out
  chat: () => [...list(process.env.GEMINI_CHAT_MODELS, "gemini-3.5-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite"), LUMINAL],
  work: () => [process.env.GEMINI_MODEL ?? "gemini-3.5-flash", LUMINAL, ...list(process.env.GEMINI_FALLBACK_MODELS, "gemini-3.5-flash-lite,gemini-3.1-flash-lite")],
  /** Background helpers (per-answer notes, grading panel, drill stock): nobody is waiting, so cost and quota matter most. */
  agent: () => list(process.env.AGENT_MODELS, `${LUMINAL},gemini-3.5-flash-lite,gemini-3.1-flash-lite`),
};
export type Chain = keyof typeof CHAINS;

/** How many independent graders score a report or exercise. More than one only when Luminal's cheap capacity is set up. */
export const panelSize = () => Number(process.env.AI_PANEL ?? (luminalConfigured() ? 3 : 1)) || 1;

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
  const ms = /\b(429|RESOURCE_EXHAUSTED)\b/.test(msg(e))
    ? (retryAfterMs(e) ?? 60_000)
    : missing(e) || /\b(401|403)\b/.test(msg(e))
      ? 3_600_000
      : 20_000;
  cooling.set(model, Date.now() + Math.min(ms, 6 * 3_600_000));
}
/** Healthy models in chain order; if every model is cooling, the one that recovers first is still tried. */
function order(chain: Chain) {
  const models = [...new Set(CHAINS[chain]())].filter((m) => m !== LUMINAL || luminalConfigured());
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
  // every paid model call passes here: the daily ceilings / kill switch (lib/budget.ts). Gemini and the (much
  // cheaper) Luminal model have separate budgets, so when Gemini's runs out the chain keeps going on Luminal.
  if (aiDisabled()) throw new AIUnavailableError("AI is switched off");
  let last: unknown = new Error("daily AI budget reached");
  for (const model of order(chain)) {
    if (!spend(model === LUMINAL ? "luminal" : "ai")) continue;
    try {
      return await run(model);
    } catch (e) {
      last = e;
      // a misconfigured Luminal key or URL must never break a feature: fall through to Gemini
      // a Gemini key/billing refusal (e.g. the spend cap) falls through to the next model too
      if (model !== LUMINAL && !transient(e) && !missing(e) && !/\b(401|403|PERMISSION_DENIED|billing|spend)\b/i.test(msg(e))) throw e;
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
      const it: AsyncIterator<string> =
        model === LUMINAL
          ? streamComplete([{ role: "system", content: system }, ...history], { temperature, signal: abort.signal })
          : (async function* () {
              const stream = await ai().models.generateContentStream({
                model,
                contents: toContents(history),
                config: { systemInstruction: system, temperature, maxOutputTokens: 1024, abortSignal: abort.signal, ...chatThinking(model) },
              });
              for await (const c of stream) if (c.text) yield c.text;
            })();
      const r = await it.next();
      return { model, first: r.done ? "" : r.value, rest: it };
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
    if (r.value) yield r.value;
  }
}

/** Upper bound for one non-streamed call before moving to the next model (a healthy diagnosis takes ~7s). */
const WORK_TIMEOUT_MS = 25_000;
const timed = <T>(p: Promise<T>, ms: number, label: string) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${label} timed out`)), ms))]);

export async function generateText(system: string, prompt: string, temperature = 0.7) {
  if (MOCK()) return mockText();
  return withFallback("work", async (model) =>
    model === LUMINAL
      ? complete([{ role: "system", content: system }, { role: "user", content: prompt }], { temperature, signal: AbortSignal.timeout(WORK_TIMEOUT_MS) })
      : ((await timed(ai().models.generateContent({ model, contents: prompt, config: { systemInstruction: system, temperature } }), WORK_TIMEOUT_MS, model)).text ?? "").trim(),
  );
}

/** Reads a document (PDF) and returns its plain text. Gemini models only (Luminal has no file input). */
export async function documentText(file: { mime: string; base64: string }) {
  if (MOCK()) return "Sam Student\nPenn State, B.S. Information Sciences and Technology, 2027\nProjects: Campus Wi-Fi monitor (Python, Grafana)\nExperience: IT Help Desk, Penn State ITS (2025-present)";
  const res = await withFallback("work", async (model) => {
    if (model === LUMINAL) throw new Error("luminal: no file input (skipped)");
    return timed(
      ai().models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ inlineData: { mimeType: file.mime, data: file.base64 } }, { text: "Return the full text of this document as plain text, keeping section headings and bullet points on their own lines. No commentary." }] }],
        config: { temperature: 0 },
      }),
      WORK_TIMEOUT_MS,
      model,
    );
  });
  return (res.text ?? "").trim();
}

/**
 * Web research with Google Search (and reading a given URL) on Google's side: returns the grounded answer and the
 * pages it used. Our server never fetches the URLs itself.
 */
export async function researchWeb(system: string, prompt: string) {
  if (MOCK())
    return {
      text: "Example Co builds software for hospitals. Its security team runs a 24/7 SOC. Interns report a recruiter call, then a technical interview on logs and networking, then a team chat.",
      sources: [{ title: "Example Co careers", url: "https://example.com/careers" }],
    };
  // grounded search is the priciest call: it counts 5 against the daily budget
  if (!spend("ai", 5)) throw new AIUnavailableError(aiDisabled() ? "AI is switched off" : "daily AI budget reached");
  // lite models first: grounding works on them, and they're quick
  const order =["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", process.env.GEMINI_MODEL ?? "gemini-3.5-flash"];
  let last: unknown;
  for (const model of [...new Set(order)]) {
    try {
      const res = await timed(
        ai().models.generateContent({ model, contents: prompt, config: { systemInstruction: system, temperature: 0.3, tools: [{ googleSearch: {} }, { urlContext: {} }] } }),
        WORK_TIMEOUT_MS,
        model,
      );
      const chunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources = [...new Map(chunks.flatMap((c) => (c.web?.uri ? [[c.web.uri, { title: (c.web.title ?? c.web.uri).slice(0, 160), url: c.web.uri }] as const] : []))).values()];
      return { text: (res.text ?? "").trim(), sources: sources.slice(0, 8) };
    } catch (e) {
      last = e;
      console.warn(`[gemini] research on ${model} failed (${msg(e).replace(/\s+/g, " ").slice(0, 100)})`);
    }
  }
  throw new AIUnavailableError(msg(last));
}

/** Pulls the JSON object out of a reply that may be wrapped in a code fence or prose. */
const jsonOf = (s: string) => {
  const t = s.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  return JSON.parse(a >= 0 && b > a ? t.slice(a, b + 1) : t);
};

/** JSON output validated with Zod; retries once on invalid output. */
export async function generateObject<T extends z.ZodType>(
  system: string,
  prompt: string,
  schema: T,
  temperature = 0.2,
  chain: Chain = "work",
): Promise<z.infer<T>> {
  if (MOCK()) return mockObject(prompt, schema);
  const jsonSchema = z.toJSONSchema(schema);
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await withFallback(chain, async (model) => {
      if (model === LUMINAL)
        return complete(
          [
            { role: "system", content: system },
            { role: "user", content: `${prompt}\n\nReturn ONLY one JSON object (no prose, no code fence) matching this JSON Schema:\n${JSON.stringify(jsonSchema)}` },
          ],
          { temperature, json: true, signal: AbortSignal.timeout(WORK_TIMEOUT_MS) },
        );
      const res = await timed(
        ai().models.generateContent({
          model,
          contents: attempt === 0 ? prompt : `${prompt}\n\nReturn ONLY valid JSON matching the schema.`,
          config: { systemInstruction: system, temperature, responseMimeType: "application/json", responseJsonSchema: jsonSchema },
        }),
        WORK_TIMEOUT_MS,
        model,
      );
      return res.text ?? "";
    });
    try {
      return schema.parse(jsonOf(text));
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error(`AI returned invalid JSON: ${String(lastError)}`);
}
