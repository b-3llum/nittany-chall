import "server-only";
import { and, asc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { db, schema, } from "@/lib/db";
import type { PlanKind } from "@/lib/db/schema";

const { planItems: PI } = schema;

/** When a student finishes something, tick off the matching planned block (nearest one within ±3 days). */
export async function completePlanned(userId: string, kinds: PlanKind[], gap?: string) {
  const now = Date.now();
  const rows = await db
    .select()
    .from(PI)
    .where(
      and(
        eq(PI.userId, userId),
        inArray(PI.kind, kinds),
        isNull(PI.doneAt),
        gte(PI.startsAt, new Date(now - 3 * 86400000)),
        lte(PI.startsAt, new Date(now + 3 * 86400000)),
      ),
    )
    .orderBy(asc(PI.startsAt));
  const pick = rows.find((r) => gap && r.gapKey === gap) ?? rows[0];
  if (pick) await db.update(PI).set({ doneAt: new Date() }).where(eq(PI.id, pick.id));
}

export const PLAN_LABEL: Record<PlanKind, string> = {
  interview: "Mock interview",
  drill: "Drill",
  exercise: "Hands-on",
  mentor: "Mentor chat",
  study: "Study",
};
