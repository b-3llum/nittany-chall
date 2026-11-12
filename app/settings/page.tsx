import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { Button, Card } from "@/components/ui";
import { db, schema } from "@/lib/db";
import { getViewer } from "@/lib/identity";
import { deleteMyData, setPrefs } from "@/lib/settings/actions";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings(props: PageProps<"/settings">) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in?next=/settings");
  const { saved, confirm } = await props.searchParams;
  const [prefs] = await db.select().from(schema.studentPrefs).where(eq(schema.studentPrefs.userId, viewer.user.id)).limit(1);

  return (
    <>
      <SiteHeader right={<Link href="/home" className="text-ink-2 hover:text-ink">Home</Link>} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-20 md:px-6">
        <h1 className="t-title">Settings</h1>
        <p className="t-meta break-anywhere mt-2">{viewer.user.email}</p>

        {viewer.user.role === "student" ? (
          <Card className="mt-8">
            <form action={setPrefs} className="flex flex-col gap-5">
              <label className="flex items-start gap-3">
                <input type="checkbox" name="reminders" defaultChecked={prefs?.reminders === "on"} className="mt-1" />
                <span><span className="t-label block">Weekly practice reminder</span><span className="t-meta">One short email on your practice days.</span></span>
              </label>
              <label className="flex items-start gap-3">
                <input type="checkbox" name="facultyShare" defaultChecked={!!prefs?.facultyShare} className="mt-1" />
                <span>
                  <span className="t-label block">Share my results with Penn State faculty, anonymously</span>
                  <span className="t-meta">Faculty only see totals, like how many students struggle with a skill. Never your name or answers.</span>
                </span>
              </label>
              <div className="flex items-center gap-3">
                <Button type="submit">Save</Button>
                {saved ? <span role="status" className="t-small text-good">Saved.</span> : null}
              </div>
            </form>
          </Card>
        ) : null}

        <Card className="mt-8 border-bad/30">
          <p className="t-card">Delete my data</p>
          <p className="t-small mt-2 text-ink-2">Permanently deletes your account, interviews, answers and requests. This can&apos;t be undone.</p>
          <form action={deleteMyData} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <label className="flex-1">
              <span className="sr-only">Type delete to confirm</span>
              <input name="confirm" placeholder='Type "delete" to confirm' className="w-full rounded-xl border border-rule bg-paper px-4 py-3 t-body" />
            </label>
            <Button variant="danger" type="submit">Delete everything</Button>
          </form>
          {confirm ? <p role="alert" className="t-small mt-2 text-bad">Type “delete” to confirm.</p> : null}
        </Card>
      </main>
    </>
  );
}
