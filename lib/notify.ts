import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

/* ── Presence and typing (in memory: the app runs as one server process) ── */

const lastSeen = new Map<string, number>();
const typing = new Map<string, number>(); // `${requestId}:${userId}` -> ms

/** Called by the live stream on every heartbeat while a tab is open. */
export const touchPresence = (userId: string) => lastSeen.set(userId, Date.now());

/** Someone with an open tab in the last 45 s sees messages live, so we don't also email them. */
export const isOnline = (userId: string) => Date.now() - (lastSeen.get(userId) ?? 0) < 45_000;

export const setTyping = (requestId: string, userId: string) => typing.set(`${requestId}:${userId}`, Date.now());
export const clearTyping = (requestId: string, userId: string) => typing.delete(`${requestId}:${userId}`);
export const isTyping = (requestId: string, userId: string) => Date.now() - (typing.get(`${requestId}:${userId}`) ?? 0) < 5_000;

/* ── Email preferences ── */

export type NotifyPrefs = { emailMessages: boolean; emailRequests: boolean };

export async function notifyPrefs(userId: string): Promise<NotifyPrefs> {
  const [p] = await db.select().from(schema.notificationPrefs).where(eq(schema.notificationPrefs.userId, userId)).limit(1);
  return { emailMessages: p?.emailMessages ?? true, emailRequests: p?.emailRequests ?? true };
}

export async function setNotifyPrefs(userId: string, p: Partial<NotifyPrefs>) {
  const cur = await notifyPrefs(userId);
  const next = { ...cur, ...p };
  await db.insert(schema.notificationPrefs).values({ userId, ...next }).onDuplicateKeyUpdate({ set: next });
}

/* ── One-click unsubscribe links (signed, so nobody can turn off someone else's emails) ── */

export type EmailKind = "messages" | "requests";
const secret = () => {
  const s = process.env.BETTER_AUTH_SECRET;
  if (!s) throw new Error("BETTER_AUTH_SECRET is not set"); // never sign with a guessable fallback
  return s;
};
const sign = (userId: string, kind: EmailKind) => createHmac("sha256", secret()).update(`unsub:${userId}:${kind}`).digest("base64url").slice(0, 32);

export function unsubscribeUrl(userId: string, kind: EmailKind) {
  const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return `${base}/unsubscribe?u=${encodeURIComponent(userId)}&k=${kind}&t=${sign(userId, kind)}`;
}

export function verifyUnsubscribe(userId: string, kind: string, token: string): kind is EmailKind {
  if (kind !== "messages" && kind !== "requests") return false;
  const a = Buffer.from(sign(userId, kind));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
