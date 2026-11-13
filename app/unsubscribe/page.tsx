import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { SubmitButton } from "@/components/submit-button";
import { confirmUnsubscribe } from "@/lib/settings/actions";

export const metadata: Metadata = { title: "Email preferences" };

const WHAT = { messages: "new message emails", requests: "new mentoring request emails" } as const;

export default async function Unsubscribe(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await props.searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const done = one(sp.done) as keyof typeof WHAT;
  const kind = one(sp.k) as keyof typeof WHAT;

  if (one(sp.bad))
    return (
      <LegalPage title="That link didn't work" intro={<p>The link may be incomplete. You can change email settings any time in <Link className="link" href="/settings">Settings</Link>.</p>}>
        <span />
      </LegalPage>
    );

  if (done in WHAT)
    return (
      <LegalPage title="You're unsubscribed" intro={<p>We won&apos;t send you {WHAT[done]} anymore. You&apos;ll still see everything in the app, and you can turn emails back on in <Link className="link" href="/settings">Settings</Link>.</p>}>
        <span />
      </LegalPage>
    );

  return (
    <LegalPage title="Turn off emails?" intro={<p>Stop {WHAT[kind] ?? "these emails"}? You&apos;ll still see everything when you open the app.</p>}>
      <form action={confirmUnsubscribe} className="flex flex-wrap gap-3">
        <input type="hidden" name="u" value={one(sp.u)} />
        <input type="hidden" name="k" value={kind} />
        <input type="hidden" name="t" value={one(sp.t)} />
        <SubmitButton>Turn off {WHAT[kind] ?? "emails"}</SubmitButton>
        <Link href="/" className="press inline-flex min-h-11 items-center rounded-full px-5 t-label text-ink-2 hover:text-ink">Keep them</Link>
      </form>
    </LegalPage>
  );
}
