"use server";

import { eq, or } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/lib/db";
import { getViewer } from "@/lib/identity";
import { isAdmin } from "@/lib/admin";
import { sendEmail } from "@/lib/email";
import { setNotifyPrefs, verifyUnsubscribe } from "@/lib/notify";

const { studentPrefs, user, mentorProfiles, reports, interviewSessions, attempts, onboardingState, events, connectionRequests } = schema;

export async function setPrefs(fd: FormData) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in");
  const facultyShare = fd.get("facultyShare") === "on";
  const reminders = fd.get("reminders") === "on" ? "on" : "off";
  await db
    .insert(studentPrefs)
    .values({ userId: viewer.user.id, facultyShare, reminders })
    .onDuplicateKeyUpdate({ set: { facultyShare, reminders } });
  redirect("/settings?saved=1");
}

export async function setNotifications(fd: FormData) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in");
  await setNotifyPrefs(viewer.user.id, { emailMessages: fd.get("emailMessages") === "on", emailRequests: fd.get("emailRequests") === "on" });
  redirect("/settings?saved=notifications");
}

/** From the one-click link in an email (the page asks for a click first, so link scanners can't trigger it). */
export async function confirmUnsubscribe(fd: FormData) {
  const u = String(fd.get("u") ?? "");
  const k = String(fd.get("k") ?? "");
  const t = String(fd.get("t") ?? "");
  if (!verifyUnsubscribe(u, k, t)) redirect("/unsubscribe?bad=1");
  await setNotifyPrefs(u, k === "messages" ? { emailMessages: false } : { emailRequests: false });
  redirect(`/unsubscribe?done=${k}`);
}

/** Permanently deletes the account and everything tied to it. */
export async function deleteMyData(fd: FormData) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in");
  if (String(fd.get("confirm")).trim().toLowerCase() !== "delete") redirect("/settings?confirm=1");
  const id = viewer.user.id;
  await db.delete(schema.feedback).where(or(eq(schema.feedback.userId, id), eq(schema.feedback.anonId, viewer.anonId)));
  await db.delete(attempts).where(or(eq(attempts.userId, id), eq(attempts.anonId, viewer.anonId)));
  await db.delete(interviewSessions).where(or(eq(interviewSessions.userId, id), eq(interviewSessions.anonId, viewer.anonId)));
  await db.delete(onboardingState).where(or(eq(onboardingState.userId, id), eq(onboardingState.anonId, viewer.anonId)));
  await db.delete(events).where(or(eq(events.userId, id), eq(events.anonId, viewer.anonId)));
  await db.delete(schema.candidateProfiles).where(or(eq(schema.candidateProfiles.owner, `u:${id}`), eq(schema.candidateProfiles.owner, `a:${viewer.anonId}`)));
  await db.delete(connectionRequests).where(or(eq(connectionRequests.studentId, id), eq(connectionRequests.mentorId, id)));
  await db.delete(user).where(eq(user.id, id)); // cascades sessions, accounts, profiles, prefs, mentor data
  redirect("/?deleted=1");
}

async function requireAdmin() {
  const viewer = await getViewer();
  if (!(await isAdmin(viewer))) redirect("/home");
  return viewer;
}

export async function approveMentor(userId: string) {
  const admin = await requireAdmin();
  // approving never lifts a suspension
  const [target] = await db.select({ status: user.status }).from(user).where(eq(user.id, userId)).limit(1);
  if (!target || target.status === "suspended") redirect("/admin");
  await db.update(mentorProfiles).set({ approvedAt: new Date(), approvedBy: admin.user!.id }).where(eq(mentorProfiles.userId, userId));
  await db.update(user).set({ status: "active" }).where(eq(user.id, userId));
  const [u] = await db.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, userId)).limit(1);
  if (u)
    await sendEmail({
      to: u.email,
      subject: "You're approved as a mentor",
      preheader: "Penn State students can now find you.",
      heading: "Welcome aboard, you're approved",
      body: [
        `Hi ${u.name.split(" ")[0]},`,
        "Your mentor profile is now visible to Penn State students who are working on the skills you picked.",
        "When someone asks for a chat, we'll email you. Each request is about 15 minutes, and you'll never get more than your monthly limit.",
      ],
      cta: { label: "Open your dashboard", url: `${process.env.BETTER_AUTH_URL ?? ""}/home` },
      footnote: ["You can change your monthly limit or pause anytime from your dashboard."],
    }).catch(() => {});
  redirect("/admin");
}

export async function suspendUser(userId: string) {
  await requireAdmin();
  await db.update(user).set({ status: "suspended" }).where(eq(user.id, userId));
  await db.delete(schema.session).where(eq(schema.session.userId, userId)); // signed out everywhere, right away
  redirect("/admin");
}

export async function resolveReport(id: string) {
  await requireAdmin();
  await db.update(reports).set({ status: "resolved" }).where(eq(reports.id, id));
  redirect("/admin");
}
