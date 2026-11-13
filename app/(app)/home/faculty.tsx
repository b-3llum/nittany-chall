import { BarList } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Card, Empty, LinkButton, PageHeader, Panel, cx, toneSoft } from "@/components/ui";
import { getTrack, TRACKS } from "@/lib/content/tracks";
import { plural } from "@/lib/format";
import { sharedGapStats } from "@/lib/network";

export async function FacultyHome() {
  const stats = await sharedGapStats();
  const top = stats.rows[0];
  return (
    <>
      <PageHeader
        title="Where students get stuck"
        description={`Aggregated from ${plural(stats.students, "student")} who chose to share their results. No individual data is shown.`}
        actions={<LinkButton href="/skills" variant="secondary"><Icon name="skills" size={16} />Browse the skill map</LinkButton>}
      />
      <section className="grid gap-3 sm:grid-cols-3">
        <Tile label="Students sharing" value={String(stats.students)} tone="lilac" />
        <Tile label="Most common gap" value={top ? getTrack(top.trackId)?.gaps[top.gap]?.concept_name ?? top.gap : "–"} tone="rose" />
        <Tile label="Tracks" value={TRACKS.map((t) => t.name).join(" · ")} tone="sky" />
      </section>
      <section className="mt-3 grid gap-3 lg:grid-cols-2">
        {TRACKS.map((t) => {
          const rows = stats.rows.filter((r) => r.trackId === t.id);
          return (
            <Panel key={t.id} title={t.name} hint="Students whose #1 gap is each skill">
              {rows.length === 0 ? (
                <Empty title="Not enough shared data yet." body="Totals appear once students opt in." />
              ) : (
                <BarList tone="lilac" rows={rows.map((r) => ({ label: t.gaps[r.gap]?.concept_name ?? r.gap, value: r.n }))} format={(n) => plural(n, "student")} />
              )}
            </Panel>
          );
        })}
      </section>
    </>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone: "lilac" | "rose" | "sky" }) {
  return (
    <Card className={cx("border-transparent", toneSoft[tone])}>
      <p className="text-[12px] font-medium opacity-80">{label}</p>
      <p className="mt-1 text-[18px] font-semibold text-ink t-num">{value}</p>
    </Card>
  );
}
