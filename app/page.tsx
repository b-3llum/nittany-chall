import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { LinkButton } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { TRACKS, UPCOMING_TRACKS } from "@/lib/content/tracks";

const steps = [
  {
    n: "01",
    title: "A real interview, out loud",
    body: "A tough technical interviewer asks you questions by voice and pushes back when your answer is vague.",
  },
  {
    n: "02",
    title: "Prove it on real work",
    body: "Then a hands-on task: real-looking logs, emails or code. Talking about it isn't the same as doing it.",
  },
  {
    n: "03",
    title: "Your exact gap, and how to close it",
    body: "See the one skill you'd get caught on, practice it with fresh drills, and meet a Penn State mentor who knows it.",
  },
];

export default function Landing() {
  return (
    <>
      <SiteHeader
        right={
          <>
            <Link href="/mentors/join" className="hidden sm:inline text-ink-2 hover:text-ink">Become a mentor</Link>
            <Link href="/sign-in" className="text-ink-2 hover:text-ink">Sign in</Link>
          </>
        }
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 md:px-6">
        <section className="pb-16 pt-10 md:pb-28 md:pt-20">
          <p className="t-meta">For Penn State students · Free</p>
          <h1 className="t-display mt-4 max-w-[13em]">{BRAND.tagline}</h1>
          <p className="t-body measure mt-6 text-ink-2">
            A 3-minute mock interview shows you where you stand. No account needed to try it.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton href="/start">Start a mock interview</LinkButton>
            <LinkButton href="/mentors/join" variant="secondary">I want to mentor</LinkButton>
          </div>
        </section>

        <section className="grid gap-10 border-t border-rule py-14 md:grid-cols-3 md:gap-8">
          {steps.map((s) => (
            <div key={s.n}>
              <p className="t-meta t-num">{s.n}</p>
              <h2 className="t-card mt-3">{s.title}</h2>
              <p className="t-body mt-2 text-ink-2">{s.body}</p>
            </div>
          ))}
        </section>

        <section className="border-t border-rule py-14">
          <h2 className="t-section">Tracks</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TRACKS.map((t) => (
              <li key={t.id} className="rounded-card border border-rule p-5">
                <p className="t-card">{t.name}</p>
                <p className="t-meta mt-1">{Object.keys(t.gaps).length} skills · {t.exercises.length} hands-on exercises</p>
              </li>
            ))}
            {UPCOMING_TRACKS.map((t) => (
              <li key={t.id} className="rounded-card border border-dashed border-rule p-5 text-ink-2">
                <p className="t-card">{t.name}</p>
                <p className="t-meta mt-1">Coming soon</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className="mx-auto w-full max-w-6xl border-t border-rule px-4 py-8 t-meta md:px-6">
        Built by {BRAND.team} for the Nittany AI Challenge. AI feedback is practice guidance, not an official evaluation.
      </footer>
    </>
  );
}
