"use server";

import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/lib/db";
import { track } from "@/lib/events";
import { getViewer } from "@/lib/identity";
import { loadSession } from "@/lib/interview/service";

const { shareCards: C } = schema;

async function owner(sessionId: string) {
  const viewer = await getViewer();
  if (!viewer.user) return null;
  const loaded = await loadSession(viewer, sessionId);
  if (!loaded?.diagnosis || loaded.session.userId !== viewer.user.id) return null;
  return { viewer, userId: viewer.user.id };
}

export async function createShare(sessionId: string) {
  const o = await owner(sessionId);
  if (!o) return;
  const [existing] = await db.select({ id: C.id }).from(C).where(eq(C.sessionId, sessionId)).limit(1);
  if (!existing) {
    await db.insert(C).values({ id: randomBytes(12).toString("base64url"), sessionId, userId: o.userId });
    await track(o.viewer, "share_created", { session: sessionId });
  }
  revalidatePath(`/report/${sessionId}`);
}

export async function setShareName(sessionId: string, fd: FormData) {
  const o = await owner(sessionId);
  if (!o) return;
  await db.update(C).set({ showName: fd.get("showName") === "on" }).where(and(eq(C.sessionId, sessionId), eq(C.userId, o.userId)));
  revalidatePath(`/report/${sessionId}`);
}

/** Deletes the card; the old link stops working immediately. A new share gets a new link. */
export async function stopShare(sessionId: string) {
  const o = await owner(sessionId);
  if (!o) return;
  await db.delete(C).where(and(eq(C.sessionId, sessionId), eq(C.userId, o.userId)));
  revalidatePath(`/report/${sessionId}`);
}
