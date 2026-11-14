import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader, Panel, Pill } from "@/components/ui";
import { isAdmin } from "@/lib/admin";
import { budgetToday } from "@/lib/budget";
import { questionById } from "@/lib/content/questions";
import { getTrack } from "@/lib/content/tracks";
import { loadQuestionReviews } from "@/lib/critic";
import { shortDate } from "@/lib/format";
import { getViewer } from "@/lib/identity";

export const metadata: Metadata = { title: "Question bank review (admin)" };

const BUDGET_NAME: Record<string, string> = { ai: "Gemini calls", luminal: "Luminal calls", tts: "Voice characters (TTS)", stt: "Voice uploads (bytes)" };

/**
 * What the nightly critic agent flagged in the question bank, from real answers, next to today's AI budgets.
 * Suggestions only: changes go into content/questions/*.json by hand.
 */
export default async function QuestionReviews() {
  const viewer = await getViewer();
  if (!(await isAdmin(viewer))) redirect("/home");
  const rows = await loadQuestionReviews();
  const budgets = budgetToday();

  return (
    <>
      <PageHeader
        title="Question bank review"
        description="Each night a reviewer agent reads how real candidates did on each question (asked 3+ times) and flags questions or answer keys that need work. Nothing changes automatically."
        actions={<Link href="/admin" className="t-small text-ink-2 hover:text-ink">← Admin</Link>}
      />
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
          {rows.length ? (
            rows.map((r) => {
              const q = questionById(r.trackId, r.questionId);
              const track = getTrack(r.trackId);
              return (
                <Panel key={r.questionId} title={q?.q ?? r.questionId} hint={`${track?.role ?? r.trackId} · ${r.questionId} · reviewed ${shortDate(r.reviewedAt)}`}>
                  <div className="flex flex-wrap gap-2">
                    <Pill tone="lemon">Revise</Pill>
                    <Pill>Asked {r.asked}×</Pill>
                    <Pill tone={r.avgScore10 < 25 ? "rose" : "sky"}>Avg {(r.avgScore10 / 10).toFixed(1)}/5</Pill>
                  </div>
                  <ul className="mt-3 flex list-disc flex-col gap-1 pl-5 text-[14px]">
                    {r.issues.map((x, i) => <li key={i}>{x}</li>)}
                  </ul>
                  {r.stats?.missed.length ? (
                    <p className="t-small mt-3 text-ink-2">Most missed: {r.stats.missed.slice(0, 3).map((m) => `${m.point} (${Math.round(m.rate * 100)}%)`).join(" · ")}</p>
                  ) : null}
                  {r.suggestion?.q || r.suggestion?.covers?.length ? (
                    <div className="mt-3 rounded-xl bg-mint-soft px-4 py-3 text-[14px]">
                      <p className="t-eyebrow">Suggested</p>
                      {r.suggestion.q ? <p className="mt-1">{r.suggestion.q}</p> : null}
                      {r.suggestion.covers?.length ? <ul className="mt-2 flex list-disc flex-col gap-0.5 pl-5 text-ink-2">{r.suggestion.covers.map((c, i) => <li key={i}>{c}</li>)}</ul> : null}
                    </div>
                  ) : null}
                </Panel>
              );
            })
          ) : (
            <Panel title="Nothing flagged yet">
              <p className="t-body text-ink-2">The critic reviews a question once it has been asked at least 3 times. Check back after testers start.</p>
            </Panel>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4">
          <Panel title="Today's AI budgets" hint="Resets at 00:00 UTC and on each deploy">
            <ul className="flex flex-col gap-3">
              {budgets.map((b) => (
                <li key={b.kind}>
                  <div className="flex justify-between text-[14px]"><span>{BUDGET_NAME[b.kind] ?? b.kind}</span><span className="t-num t-meta">{b.used.toLocaleString()} / {b.limit.toLocaleString()}</span></div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-3"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (b.used / b.limit) * 100)}%` }} /></div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
