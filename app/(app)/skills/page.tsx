import type { Metadata } from "next";
import Link from "next/link";
import { Ring, Sparkline } from "@/components/charts";
import { Card, Chips, PageHeader, Pill, cx, toneSoft } from "@/components/ui";
import { getTrack, TRACKS } from "@/lib/content/tracks";
import { getViewer } from "@/lib/identity";
import { loadActivity, masteryLabel, masteryTone, skillStates } from "@/lib/insights";
import { loadOnboarding } from "@/lib/onboarding/store";

export const metadata: Metadata = { title: "Skills" };

export default async function SkillsPage(props: PageProps<"/skills">) {
  const viewer = await getViewer();
  const sp = await props.searchParams;
  const [act, onboarding] = await Promise.all([loadActivity(viewer), loadOnboarding(viewer)]);
  const fallback = act.diagnosed.at(-1)?.trackId ?? onboarding.answers.trackId ?? TRACKS[0].id;
  const track = getTrack(typeof sp.track === "string" ? sp.track : fallback) ?? TRACKS[0];
  const primary = act.diagnosed.filter((d) => d.trackId === track.id).at(-1)?.primaryGap;
  // order of operation: your #1 gap, then the weakest tested skills, then untested, then the strong ones
  const rank = (s: { gap: string; mastery: number | null }) => (s.gap === primary ? -1 : s.mastery == null ? 0.55 : s.mastery);
  const skills = skillStates(track, act).sort((a, b) => rank(a) - rank(b));
  const tested = skills.filter((s) => s.mastery != null);
  const avg = tested.length ? tested.reduce((a, s) => a + s.mastery!, 0) / tested.length : null;
  const strongest = [...tested].sort((a, b) => b.mastery! - a.mastery!)[0];
  const weakest = [...tested].sort((a, b) => a.mastery! - b.mastery!)[0];
  const mine = act.diagnosed.at(-1)?.trackId ?? onboarding.answers.trackId;
  const isStudent = (viewer.user?.role ?? "student") === "student";

  return (
    <>
      <PageHeader
        title="Skill map"
        description={`The ${Object.keys(track.gaps).length} skills a ${track.role} interview checks. ${isStudent ? "Each tile blends your latest interview score with your best hands-on score." : ""}`}
      >
        <Chips active={track.id} items={TRACKS.map((t) => ({ key: t.id, href: `/skills?track=${t.id}`, label: t.id === mine ? `${t.name} (yours)` : t.name }))} />
      </PageHeader>

      {isStudent ? (
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="flex items-center gap-4 p-4">
            <Ring value={avg == null ? null : Math.round(avg * 100)} max={100} size={64} stroke={7} tone="lilac" label="Average mastery">
              <span className="text-[13px] font-semibold t-num">{avg == null ? "–" : `${Math.round(avg * 100)}%`}</span>
            </Ring>
            <div>
              <p className="t-eyebrow">Average mastery</p>
              <p className="mt-1 text-[16px] font-semibold t-num">{tested.length} of {skills.length} tested</p>
            </div>
          </Card>
          <Summary label="Your #1 gap" value={primary ? track.gaps[primary]?.concept_name ?? primary : "Take an interview"} tone="lemon" />
          {/* strongest/weakest only say something once two or more skills are tested */}
          <Summary label="Strongest" value={tested.length >= 2 ? strongest.name : "Test one more skill"} tone="mint" />
          <Summary label="Weakest" value={tested.length >= 2 ? weakest.name : "Test one more skill"} tone="rose" />
        </section>
      ) : null}

      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {skills.map((s) => {
          const tone = masteryTone(s.mastery);
          const g = track.gaps[s.gap];
          return (
            <li key={s.gap}>
              <Link href={`/skills/${track.id}/${s.gap}`} className="press group flex h-full flex-col rounded-card border border-rule bg-paper p-4 shadow-[var(--shadow)] hover:border-ink-3">
                <div className="flex items-start justify-between gap-3">
                  <Ring value={s.mastery == null ? null : Math.round(s.mastery * 100)} max={100} size={48} stroke={5} tone={tone === "neutral" ? "neutral" : tone} label={`${s.name} mastery`}>
                    <span className="text-[11px] font-semibold t-num">{s.mastery == null ? "–" : Math.round(s.mastery * 100)}</span>
                  </Ring>
                  <div className="flex flex-col items-end gap-1">
                    {s.gap === primary ? <Pill tone="rose">#1 gap</Pill> : null}
                    <Pill tone={tone}>{masteryLabel(s.mastery)}</Pill>
                  </div>
                </div>
                <p className="t-card mt-3">{s.name}</p>
                <p className="t-small mt-1 line-clamp-2 text-ink-2">{g.description}</p>
                <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                  <div className="t-meta t-num">
                    <span>Interview {s.interview != null ? `${s.interview}/5` : "–"}</span>
                    <span className="mx-1.5">·</span>
                    <span>Hands-on {s.best != null ? `${s.best}/10` : "–"}</span>
                  </div>
                  <Sparkline values={s.history} max={5} tone={tone === "neutral" ? "accent" : tone} width={56} height={20} />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Summary({ label, value, tone }: { label: string; value: string; tone: "mint" | "rose" | "lemon" }) {
  return (
    <div className={cx("rounded-card p-4", toneSoft[tone])}>
      <p className="text-[12px] font-medium opacity-90">{label}</p>
      <p className="mt-1 text-[16px] font-semibold text-ink t-num">{value}</p>
    </div>
  );
}
