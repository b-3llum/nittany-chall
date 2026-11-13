import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { skillTone } from "@/components/skill-tone";
import { Chips, Empty, LinkButton, PageHeader, Pill, cx, toneSoft } from "@/components/ui";
import { getTrack, TRACKS } from "@/lib/content/tracks";
import { plural } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { loadActivity } from "@/lib/insights";
import { newDrill } from "@/lib/interview/actions";
import { SubmitButton } from "@/components/submit-button";
import { syncCuratedExercises } from "@/lib/interview/service";
import { latestGap } from "@/lib/progress";

export const metadata: Metadata = { title: "Practice" };


export default async function PracticeLibrary(props: PageProps<"/practice">) {
  const viewer = await getViewer();
  const sp = await props.searchParams;
  const track = typeof sp.track === "string" && getTrack(sp.track) ? sp.track : "all";
  const status = sp.status === "todo" || sp.status === "done" ? sp.status : "all";
  const skill = typeof sp.skill === "string" ? sp.skill : "";
  await Promise.all(TRACKS.map(syncCuratedExercises));
  const [act, gap] = await Promise.all([loadActivity(viewer), latestGap(viewer)]);

  const byExercise = new Map<string, { best: number; n: number }>();
  for (const a of act.attempts) {
    const cur = byExercise.get(a.exerciseId);
    byExercise.set(a.exerciseId, { best: Math.max(cur?.best ?? 0, a.score), n: (cur?.n ?? 0) + 1 });
  }
  const curated = TRACKS.flatMap((t) => t.exercises.map((e) => ({ id: e.id, trackId: t.id, gap: e.gap, title: e.title, blurb: e.scenario, source: "curated" as const })));
  const drills = [...new Map(act.attempts.filter((a) => a.source === "generated").map((a) => [a.exerciseId, { id: a.exerciseId, trackId: a.trackId, gap: a.gap, title: a.title, blurb: "A drill generated for you.", source: "generated" as const }])).values()];
  const all = [...drills.reverse(), ...curated];

  const list = all.filter(
    (e) =>
      (track === "all" || e.trackId === track) &&
      (!skill || e.gap === skill) &&
      (status === "all" || (status === "done") === byExercise.has(e.id)),
  );
  const q = (o: Record<string, string>) => {
    const p = new URLSearchParams({ ...(track !== "all" ? { track } : {}), ...(status !== "all" ? { status } : {}), ...(skill ? { skill } : {}), ...o });
    for (const [k, v] of [...p]) if (!v || v === "all") p.delete(k);
    const s = p.toString();
    return `/practice${s ? `?${s}` : ""}`;
  };
  const skillTrack = track !== "all" ? getTrack(track)! : null;
  const doneCount = curated.filter((e) => byExercise.has(e.id)).length;

  return (
    <>
      <PageHeader
        title="Practice"
        description={`${curated.length} hands-on exercises built from real work: logs, emails, code and tickets. Graded line by line.`}
        actions={
          gap && viewer.user ? (
            <form action={newDrill.bind(null, gap.trackId, gap.gap)}>
              <SubmitButton pendingText="Writing your drill"><Icon name="bolt" size={16} />New drill on my gap</SubmitButton>
            </form>
          ) : null
        }
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Chips active={track} items={[{ key: "all", href: q({ track: "all", skill: "" }), label: "All tracks" }, ...TRACKS.map((t) => ({ key: t.id, href: q({ track: t.id, skill: "" }), label: t.name }))]} />
          <Chips
            active={status}
            items={[
              { key: "all", href: q({ status: "all" }), label: "Any status" },
              { key: "todo", href: q({ status: "todo" }), label: "Not started" },
              { key: "done", href: q({ status: "done" }), label: "Done" },
            ]}
          />
        </div>
        {skillTrack ? (
          <Chips
            active={skill || "any"}
            items={[{ key: "any", href: q({ skill: "" }), label: "Every skill" }, ...Object.entries(skillTrack.gaps).map(([k, g]) => ({ key: k, href: q({ skill: k }), label: g.concept_name }))]}
          />
        ) : null}
      </PageHeader>

      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="t-meta">{plural(list.length, "exercise")} · you&apos;ve done {doneCount} of {curated.length}</p>
      </div>

      {list.length === 0 ? (
        <Empty icon={<Icon name="practice" size={28} />} title="No exercises match" body="Try another filter." action={<LinkButton href="/practice" size="sm" variant="secondary">Clear filters</LinkButton>} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((e) => {
            const tone = skillTone(e.trackId, e.gap);
            const stats = byExercise.get(e.id);
            const t = getTrack(e.trackId)!;
            return (
              <li key={e.id}>
                <Link href={viewer.user ? `/practice/${e.id}` : `/sign-in?next=/practice/${e.id}`} className="press group flex h-full flex-col overflow-hidden rounded-card border border-rule bg-paper shadow-[var(--shadow)] hover:border-ink-3">
                  <div className={cx("flex items-center justify-between gap-2 px-4 py-3", toneSoft[tone])}>
                    <span className="truncate text-[12px] font-semibold">{t.gaps[e.gap]?.concept_name ?? e.gap}</span>
                    <span className="shrink-0 text-[11px] opacity-80">{e.source === "curated" ? "Hands-on" : "My drill"}</span>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <p className="t-card">{e.title}</p>
                    <p className="t-small mt-1.5 line-clamp-2 text-ink-2">{e.blurb}</p>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                      <span className="t-meta">{t.name}</span>
                      {stats ? (
                        <Pill tone={stats.best >= 7 ? "mint" : stats.best >= 5 ? "sky" : "rose"}>
                          Best {stats.best}/10 · {plural(stats.n, "try", "tries")}
                        </Pill>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 group-hover:text-ink">Start <Icon name="arrow" size={14} /></span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
