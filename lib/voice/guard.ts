import "server-only";
import { and, eq, gte, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { Viewer } from "@/lib/identity";

const S = schema.interviewSessions;

/**
 * Voice is only for interviews: the caller must own an interview that is in progress (started in the last 3 hours).
 * Without this, the speech endpoints are a free text-to-speech / transcription service on our ElevenLabs bill.
 */
const used = new Map<string, number>();
/**
 * Voice spent per interview (TTS characters / STT bytes): a full interview speaks ~5k characters, so 12k leaves room
 * while making each session worth little to an abuser. In memory; bounded size.
 */
export function sessionQuota(key: string, amount: number, max: number) {
  const now = (used.get(key) ?? 0) + amount;
  if (now > max) return false;
  used.delete(key);
  used.set(key, now);
  if (used.size > 20_000) for (const k of [...used.keys()].slice(0, 2_000)) used.delete(k);
  return true;
}

/** The caller's interview in progress (its id), or null. */
export async function inInterview(viewer: Viewer): Promise<string | null> {
  const owner = viewer.user ? eq(S.userId, viewer.user.id) : eq(S.anonId, viewer.anonId);
  const [row] = await db
    .select({ id: S.id })
    .from(S)
    // ...or ended in the last 10 minutes: the closing "thank you" is still being spoken after the session ends
    .where(and(owner, or(and(eq(S.status, "active"), gte(S.startedAt, new Date(Date.now() - 3 * 3600_000))), gte(S.endedAt, new Date(Date.now() - 10 * 60_000)))))
    .limit(1);
  return row?.id ?? null;
}
