"use server";

import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { track } from "@/lib/events";
import { getViewer } from "@/lib/identity";
import { rateLimit } from "@/lib/rate-limit";
import { loadSession } from "@/lib/interview/service";
import { BEST_OPTIONS } from "@/lib/feedback-options";

const { feedback: F } = schema;

export type FeedbackState = { ok?: boolean; error?: string } | undefined;

export async function submitFeedback(_: FeedbackState, fd: FormData): Promise<FeedbackState> {
  const viewer = await getViewer();
  if (!rateLimit(`fb:${viewer.user?.id ?? viewer.anonId}`, 10, 60 * 60 * 1000)) return { error: "Too many submissions. Try again later." };

  const sessionId = String(fd.get("sessionId") ?? "");
  const useful = Number(fd.get("useful"));
  const gapRight = String(fd.get("gapRight"));
  const recommend = Number(fd.get("recommend"));
  const best = String(fd.get("best") ?? "");
  const comment = String(fd.get("comment") ?? "").trim().slice(0, 2000);

  if (!(useful >= 1 && useful <= 5)) return { error: "Pick how useful it was (1 to 5)." };
  if (!["yes", "partly", "no"].includes(gapRight)) return { error: "Tell us if the #1 gap felt right." };
  if (!(Number.isInteger(recommend) && recommend >= 0 && recommend <= 10)) return { error: "Pick a number from 0 to 10." };

  const loaded = await loadSession(viewer, sessionId);
  if (!loaded) return { error: "We couldn't find this report." };
  const owner = viewer.user ? eq(F.userId, viewer.user.id) : eq(F.anonId, viewer.anonId);
  const [dup] = await db.select({ id: F.id }).from(F).where(and(eq(F.sessionId, sessionId), owner)).limit(1);
  if (dup) return { ok: true };

  await db.insert(F).values({
    id: crypto.randomUUID().replaceAll("-", ""),
    userId: viewer.user?.id ?? null,
    anonId: viewer.user ? null : viewer.anonId,
    sessionId,
    useful,
    gapRight: gapRight as "yes" | "partly" | "no",
    recommend,
    best: BEST_OPTIONS.some((o) => o.value === best) ? best : null,
    comment: comment || null,
  });
  await track(viewer, "feedback_sent", { session: sessionId, useful, recommend });
  return { ok: true }; // no revalidate: the form shows its own thank-you, and the next visit hides it
}
