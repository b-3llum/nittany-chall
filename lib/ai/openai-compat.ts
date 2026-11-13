import "server-only";

/**
 * Minimal client for OpenAI-compatible chat completion APIs (used for Luminal). Configured entirely by env:
 * LUMINAL_API_KEY, LUMINAL_BASE_URL (e.g. https://…/v1), LUMINAL_MODEL.
 */
export const luminalConfigured = () => Boolean(process.env.LUMINAL_API_KEY && process.env.LUMINAL_BASE_URL);
const model = () => process.env.LUMINAL_MODEL ?? "deepseek-ai/DeepSeek-V4.1-Flash";

type Msg = { role: "system" | "user" | "assistant"; content: string };

/**
 * DeepSeek reasons before answering by default, which made graded (JSON) calls take 15-30s and time out.
 * With thinking off they take ~5s and still return valid JSON. LUMINAL_THINKING=on restores reasoning.
 */
const thinking = () => (process.env.LUMINAL_THINKING === "on" ? {} : { thinking: { type: "disabled" } });

async function post(body: Record<string, unknown>, signal?: AbortSignal) {
  const res = await fetch(`${process.env.LUMINAL_BASE_URL!.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.LUMINAL_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model: model(), ...thinking(), ...body }),
    signal,
  });
  if (!res.ok) throw new Error(`luminal ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
  return res;
}

/** Reasoning models may inline their thinking; only the answer is used. */
export const stripThinking = (s: string) => s.replace(/<think>[\s\S]*?<\/think>/g, "").trim();

export async function complete(messages: Msg[], opts: { temperature?: number; json?: boolean; signal?: AbortSignal } = {}) {
  const res = await post({ messages, temperature: opts.temperature ?? 0.3, ...(opts.json ? { response_format: { type: "json_object" } } : {}) }, opts.signal);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return stripThinking(data.choices?.[0]?.message?.content ?? "");
}

/** Streams answer text (reasoning deltas are skipped). */
export async function* streamComplete(messages: Msg[], opts: { temperature?: number; signal?: AbortSignal } = {}) {
  const res = await post({ messages, temperature: opts.temperature ?? 0.7, stream: true }, opts.signal);
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let inThink = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      const data = line.replace(/^data:\s*/, "").trim();
      if (!data || data === "[DONE]" || !line.startsWith("data:")) continue;
      let text = (JSON.parse(data) as { choices?: { delta?: { content?: string } }[] }).choices?.[0]?.delta?.content ?? "";
      // drop inline <think> sections that arrive across chunks
      while (text) {
        if (inThink) {
          const end = text.indexOf("</think>");
          if (end < 0) {
            text = "";
            break;
          }
          inThink = false;
          text = text.slice(end + 8);
        } else {
          const start = text.indexOf("<think>");
          if (start < 0) break;
          if (start > 0) yield text.slice(0, start);
          inThink = true;
          text = text.slice(start + 7);
        }
      }
      if (text) yield text;
    }
  }
}
