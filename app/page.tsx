import { cookies } from "next/headers";
import Link from "next/link";
import { Ring } from "@/components/charts";
import { ThemeSwitch } from "@/components/theme-switch";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { Avatar, LinkButton, cx, toneSoft, type Tone } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { BANK } from "@/lib/content/questions";
import { TRACKS, UPCOMING_TRACKS } from "@/lib/content/tracks";

const steps: { n: string; title: string; body: string; tone: Tone; icon: "mic" | "practice" | "target" }[] = [
  { n: "01", title: "A realistic interview, out loud", body: "An AI interviewer starts with a chat about you, then asks technical questions by voice that start easy and adapt. Stuck? You get a nudge, not a wall.", tone: "lilac", icon: "mic" },
  { n: "02", title: "See exactly what you missed", body: "Your #1 gap, what a strong answer covers for every question, and coaching on your pace and filler words.", tone: "sky", icon: "target" },
  { n: "03", title: "Prove it, then close it", body: "Hands-on tasks with real-looking logs or code, prep for a specific job posting, interview questions about your own resume, and a Penn State mentor.", tone: "mint", icon: "practice" },
];

export default async function Landing() {
  const theme = (await cookies()).get("theme")?.value;
  return (
    <div className="frame-glow min-h-dvh">
      <header className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 md:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">{BRAND.name}</span>
        </Link>
        <nav className="flex items-center gap-2 text-[14px]">
          <div className="hidden w-[168px] md:block"><ThemeSwitch initial={theme === "light" || theme === "dark" ? theme : "system"} /></div>
          <Link href="/mentors/join" prefetch={false} className="hidden rounded-full px-3 py-2 text-ink-2 hover:text-ink sm:inline">Become a mentor</Link>
          <Link href="/sign-in" className="rounded-full px-3 py-2 text-ink-2 hover:text-ink">Sign in</Link>
          <Link href="/sign-up" className="rounded-full px-3 py-2 text-ink-2 hover:text-ink">Sign up</Link>
          {/* the wrapper hides it on phones: the button's own inline-flex would beat a `hidden` class on it */}
          <span className="hidden sm:inline-flex"><LinkButton href="/start" size="sm" variant="secondary">Get started</LinkButton></span>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 md:px-8">
        <section className="grid items-center gap-10 pb-16 pt-8 md:pt-16 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
          <div>
            <p className="t-label text-lilac">For Penn State students · Free</p>
            <h1 className="t-display mt-5 max-w-[12em]">{BRAND.tagline}</h1>
            <p className="t-body measure mt-5 text-[17px] text-ink-2">
              A 3-minute mock interview shows you where you stand. Add your resume or a real job posting and it asks about your projects and that role. Then hands-on exercises and Penn State mentors help you close the gap. No account needed to try it.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/start">Start a mock interview<Icon name="arrow" size={16} /></LinkButton>
              <LinkButton href="/mentors/join" prefetch={false} variant="secondary">I want to mentor</LinkButton>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4">
              {[
                [String(Object.values(BANK).reduce((n, gaps) => n + Object.values(gaps).flat().length, 0)), "interview questions"],
                [String(TRACKS.reduce((n, t) => n + t.exercises.length, 0)), "hands-on exercises"],
                ["3 min", "to your first report"],
              ].map(([v, l]) => (
                <div key={l}>
                  <dt className="t-meta order-2">{l}</dt>
                  <dd className="text-[24px] font-semibold tracking-tight t-num">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <Preview />
        </section>

        <section className="stagger grid gap-3 py-12 md:grid-cols-3">
          {steps.map((s) => (
            <div key={s.n} className="rounded-card border border-rule bg-paper p-6 shadow-[var(--shadow)]">
              <div className="flex items-center justify-between">
                <span className={cx("inline-flex size-11 items-center justify-center rounded-2xl", toneSoft[s.tone])}><Icon name={s.icon} size={20} /></span>
                <span className="t-meta t-num">{s.n}</span>
              </div>
              <h2 className="t-section mt-5">{s.title}</h2>
              <p className="t-small mt-2 text-ink-2">{s.body}</p>
            </div>
          ))}
        </section>

        <section className="py-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="t-title">Tracks</h2>
              <p className="t-small mt-1.5 text-ink-2">Each one is built from the skills real interviewers check for that role.</p>
            </div>
            <LinkButton href="/start" variant="secondary">Pick yours</LinkButton>
          </div>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {TRACKS.map((t, i) => (
              <li key={t.id} className={cx("flex flex-col rounded-card p-5 lg:col-span-1", [toneSoft.lilac, toneSoft.sky, toneSoft.mint][i % 3])}>
                <p className="t-card text-ink">{t.name}</p>
                <p className="mt-1 text-[13px] text-ink-2">{t.role}</p>
                <div className="mt-6 flex items-center gap-2">
                  <Avatar name={t.interviewer.name} size={28} tone="neutral" />
                  <p className="text-[12px] text-ink-2">AI interviewer: {t.interviewer.name}</p>
                </div>
                <p className="mt-3 text-[12px] font-medium">{Object.keys(t.gaps).length} skills · {t.exercises.length} exercises</p>
              </li>
            ))}
            {UPCOMING_TRACKS.map((t) => (
              <li key={t.id} className="rounded-card border border-dashed border-rule bg-paper/60 p-5 text-ink-2">
                <p className="t-card">{t.name}</p>
                <p className="mt-1 text-[13px]">{t.role}</p>
                <p className="mt-6 text-[12px] font-medium">Coming soon</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="my-12 grid items-center gap-8 overflow-hidden rounded-[28px] bg-ink p-8 text-paper md:grid-cols-[1.4fr_1fr] md:p-12">
          <div>
            <h2 className="text-[28px] font-semibold leading-tight tracking-tight md:text-[36px]">Remember who helped you get your first job?</h2>
            <p className="mt-3 max-w-lg text-[15px] opacity-75">
              Penn State alumni and faculty: give one student 15 minutes a month on the exact skill they&apos;re stuck on. You set the limit, you can pause anytime, and every mentor is verified.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {/* explicit link styles: the primary variant's bg-ink/text-paper would otherwise win and hide the label */}
              <Link href="/mentors/join" prefetch={false} className="press inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-paper px-5 t-label text-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper">
                Become a mentor<Icon name="arrow" size={16} />
              </Link>
            </div>
          </div>
          <ul className="flex flex-col gap-2">
            {[
              ["mentors", "Matched by the skill a student needs"],
              ["clock", "1, 2 or 4 students a month, or pause"],
              ["shield", "Verified profiles and a code of conduct"],
            ].map(([icon, text]) => (
              <li key={text} className="flex items-center gap-3 rounded-2xl bg-paper/10 px-4 py-3 text-[14px]">
                <Icon name={icon as "mentors"} size={18} />
                {text}
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-rule px-4 py-8 t-meta md:px-8">
        <span>Built by {BRAND.team} for the Nittany AI Challenge. A student project, not an official Penn State service.</span>
        <span className="flex flex-wrap gap-4">
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <Link href="/terms" className="hover:text-ink">Terms</Link>
          <span>AI feedback is practice guidance, not an official evaluation.</span>
        </span>
      </footer>
    </div>
  );
}

/** A still of the real app, built from the same components (no screenshot to go stale). */
function Preview() {
  const tiles: [string, Tone, string][] = [
    ["Windows Log Analysis", "rose", "#1 gap"],
    ["SIEM Triage", "lemon", "Shaky"],
    ["Incident Response", "sky", "Solid"],
    ["Phishing Analysis", "mint", "Strong"],
  ];
  return (
    <div aria-hidden className="relative">
      <div className="overflow-hidden rounded-[24px] border border-rule bg-paper shadow-[var(--shadow)]">
        <div className="flex items-center gap-2 border-b border-rule px-4 py-3">
          <span className="flex items-center gap-1.5 text-[12px] text-ink-2"><Icon name="overview" size={13} />Overview</span>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-lg border border-rule p-3">
            <Ring value={7} max={10} size={56} stroke={6} tone="lilac" label="Readiness"><span className="text-[14px] font-semibold">7</span></Ring>
            <div>
              <p className="t-eyebrow">Interview readiness</p>
              <p className="text-[16px] font-semibold t-num">7/10</p>
              <p className="text-[11px] text-good">+3 since last interview</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-rule p-3">
            <Ring value={2} max={3} size={56} stroke={6} tone="sky" label="Plan"><span className="text-[12px] font-semibold">2/3</span></Ring>
            <div>
              <p className="t-eyebrow">This week&apos;s plan</p>
              <p className="text-[16px] font-semibold t-num">2 of 3 blocks</p>
              <p className="text-[11px] text-ink-2">Next: Drill, Thu 7 PM</p>
            </div>
          </div>
          <div className="rounded-lg border border-rule p-3 sm:col-span-2">
            <p className="text-[13px] font-semibold">Your progress</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {tiles.map(([name, tone, label]) => (
                <div key={name} className={cx("flex min-h-[72px] flex-col justify-between rounded-md p-2.5", toneSoft[tone])}>
                  <span className="text-[12px] font-medium leading-tight">{name}</span>
                  <span className="text-[10px] font-medium opacity-90">{label}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2 rounded-lg bg-paper-2 p-3 sm:col-span-2">
            <div className="flex items-start gap-2">
              <Avatar name="Dana" size={26} tone="lilac" />
              <p className="rounded-2xl rounded-bl-md bg-paper px-3 py-2 text-[12px]">You see 300 failed logons, then one success from the same IP. Which event IDs, and what do you do next?</p>
            </div>
            <p className="max-w-[80%] self-end rounded-2xl rounded-br-md bg-ink px-3 py-2 text-[12px] text-paper">4625 for the failures, 4624 for the success. I&apos;d check the logon type and isolate the host…</p>
          </div>
        </div>
      </div>
    </div>
  );
}
