import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Planner } from "@/components/planner/week";
import { TRACKS } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import { getViewer } from "@/lib/identity";
import { planWindow } from "@/lib/insights";
import { latestGap } from "@/lib/progress";

export const metadata: Metadata = { title: "Planner" };

export default async function PlannerPage(props: PageProps<"/planner">) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in?next=/planner");
  const sp = await props.searchParams;
  const week = typeof sp.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : null;
  const anchor = week ? new Date(`${week}T12:00:00Z`) : new Date();
  const [items, [prefs], gap] = await Promise.all([
    planWindow(viewer.user.id, new Date(anchor.getTime() - 9 * 86400000), new Date(anchor.getTime() + 9 * 86400000)),
    db.select().from(schema.studentPrefs).where(eq(schema.studentPrefs.userId, viewer.user.id)).limit(1),
    latestGap(viewer),
  ]);

  return (
    <Planner
      items={items.map((i) => ({ id: i.id, kind: i.kind, title: i.title, trackId: i.trackId, gapKey: i.gapKey, startsAt: i.startsAt.toISOString(), durationMin: i.durationMin, done: !!i.doneAt }))}
      week={week}
      tracks={TRACKS.map((t) => ({ id: t.id, name: t.name, gaps: Object.entries(t.gaps).map(([key, g]) => ({ key, name: g.concept_name })) }))}
      defaultTrack={gap?.trackId ?? prefs?.trackId ?? TRACKS[0].id}
      defaultGap={gap?.gap}
      pledge={prefs?.pledge ?? null}
    />
  );
}
