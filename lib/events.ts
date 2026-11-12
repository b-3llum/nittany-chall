import "server-only";
import { db, schema } from "@/lib/db";
import type { Viewer } from "@/lib/identity";

/** Decision/outcome events only (funnel + validation metrics). Never blocks the user on failure. */
export async function track(viewer: Viewer, name: string, props?: Record<string, unknown>) {
  try {
    await db.insert(schema.events).values({ anonId: viewer.anonId, userId: viewer.user?.id ?? null, name, props: props ?? null });
  } catch (e) {
    console.error("[events] failed", name, e);
  }
}
