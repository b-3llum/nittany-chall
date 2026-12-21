import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Card, PageHeader } from "@/components/ui";
import { db, schema } from "@/lib/db";
import { getViewer } from "@/lib/identity";
import { deleteMyData, setNotifications, setPrefs } from "@/lib/settings/actions";
import { notifyPrefs } from "@/lib/notify";
import { SubmitButton } from "@/components/submit-button";
import { Icon } from "@/components/icons";
import { NotificationToggle } from "@/components/messages/live";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings(props: PageProps<"/settings">) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in?next=/settings");
  const { saved, confirm } = await props.searchParams;
  const [[prefs], notif] = await Promise.all([
    db.select().from(schema.studentPrefs).where(eq(schema.studentPrefs.userId, viewer.user.id)).limit(1),
    notifyPrefs(viewer.user.id),
  ]);

  return (
    <>
      {/* one centered column: never a narrow block stuck to one side */}
      <div className="mx-auto w-full max-w-2xl">
        <PageHeader title="Settings" description={<span className="break-anywhere">{viewer.user.email}</span>} />

        {viewer.user.role === "student" ? (
          <Card className="mt-4">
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
                <SubmitButton>Save</SubmitButton>
                {saved === "1" ? <span role="status" className="pop inline-flex items-center gap-1 t-small text-good"><Icon name="check" size={14} />Saved.</span> : null}
              </div>
            </form>
          </Card>
        ) : null}

        <Card className="mt-4">
          <p className="t-card">Notifications</p>
          <p className="t-small mt-1 text-ink-2">While {`you're`} on the site, new messages appear instantly. Emails are only sent when {`you're`} away.</p>
          <form action={setNotifications} className="mt-4 flex flex-col gap-5">
            <label className="flex items-start gap-3">
              <input type="checkbox" name="emailMessages" defaultChecked={notif.emailMessages} className="mt-1" />
              <span><span className="t-label block">Email me about new messages</span><span className="t-meta">At most one email per conversation until you read it.</span></span>
            </label>
            {viewer.user.role === "mentor" ? (
              <label className="flex items-start gap-3">
                <input type="checkbox" name="emailRequests" defaultChecked={notif.emailRequests} className="mt-1" />
                <span><span className="t-label block">Email me about new mentoring requests</span><span className="t-meta">You&apos;ll still see requests in Messages.</span></span>
              </label>
            ) : (
              <input type="hidden" name="emailRequests" value={notif.emailRequests ? "on" : ""} />
            )}
            <div><NotificationToggle /></div>
            <div className="flex items-center gap-3">
              <SubmitButton>Save</SubmitButton>
              {saved === "notifications" ? <span role="status" className="pop inline-flex items-center gap-1 t-small text-good"><Icon name="check" size={14} />Saved.</span> : null}
            </div>
          </form>
        </Card>

        <Card className="mt-4 border-bad/30">
          <p className="t-card">Delete my data</p>
          <p className="t-small mt-2 text-ink-2">Permanently deletes your account, interviews, answers and requests. This can&apos;t be undone.</p>
          <form action={deleteMyData} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <label className="flex-1">
              <span className="sr-only">Type delete to confirm</span>
              <input name="confirm" placeholder='Type "delete" to confirm' className="w-full rounded-xl border border-rule bg-paper px-4 py-3 t-body" />
            </label>
            <SubmitButton variant="danger">Delete everything</SubmitButton>
          </form>
          {confirm ? <p role="alert" className="t-small mt-2 text-bad">Type “delete” to confirm.</p> : null}
        </Card>
      </div>
    </>
  );
}
