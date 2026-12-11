"use server";

import { and, eq, gte, inArray } from "drizzle-orm";
import { emailVerificationRequired } from "@/lib/auth";
import { redirect } from "next/navigation";
import { z } from "zod";
import { generateText } from "@/lib/ai/gemini";
import { TRACKS } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { track } from "@/lib/events";
import { getViewer } from "@/lib/identity";
import { notifyPrefs, unsubscribeUrl } from "@/lib/notify";
import { limit } from "@/lib/rate-limit";
import { OUTREACH_SYSTEM, outreachPrompt } from "@/lib/interview/prompts";
import { loadMentor, monthStart } from "./repo";
import { safeFirstName, safeName } from "@/lib/safe-name";

const { connectionRequests: CR, mentorProfiles: MP, user, reports } = schema;
const appUrl = () => process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

export type ActionState = { error?: string; ok?: string; draft?: string } | undefined;

function gapName(gap?: string | null) {
  if (!gap) return null;
  for (const t of TRACKS) if (t.gaps[gap]) return { name: t.gaps[gap].concept_name, role: t.role };
  return null;
}

export async function draftOutreach(mentorId: string, gap: string | null): Promise<string> {
  const viewer = await getViewer();
  if (!viewer.user) return "";
  const m = await loadMentor(mentorId);
  const g = gapName(gap);
  if (!m || !g) return "";
  if (!(await limit("draft", viewer.user.id, 20, 100))) return "";
  try {
    return await generateText(
      OUTREACH_SYSTEM,
      outreachPrompt({ student: viewer.user.name, mentor: m, gapName: g.name, role: g.role }),
      0.6,
    );
  } catch {
    return "";
  }
}

export async function requestConnection(_: ActionState, fd: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer.user) return { error: "Please sign in first." };
  if (emailVerificationRequired() && !viewer.user.emailVerified) return { error: "Please confirm your email first." };
  const p = z
    .object({ mentorId: z.string().min(1), gap: z.string().optional(), message: z.string().trim().min(40, "Write at least a couple of sentences.").max(1200) })
    .safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check your message." };
  const { mentorId, gap, message } = p.data;
  if (mentorId === viewer.user.id) return { error: "That's you." };

  const m = await loadMentor(mentorId);
  if (!m) return { error: "This mentor isn't available." };
  if (m.loadThisMonth >= m.monthlyCap) return { error: `${m.name} is fully booked this month. Try another mentor.` };

  const open = await db
    .select({ id: CR.id })
    .from(CR)
    .where(and(eq(CR.studentId, viewer.user.id), eq(CR.mentorId, mentorId), inArray(CR.status, ["pending", "accepted"])))
    .limit(1);
  if (open.length) return { error: "You already have a request with this mentor." };

  const mine = await db
    .select({ id: CR.id })
    .from(CR)
    .where(and(eq(CR.studentId, viewer.user.id), gte(CR.createdAt, monthStart())));
  if (mine.length >= 5) return { error: "You can send up to 5 requests a month. This keeps mentors from getting overwhelmed." };

  const id = crypto.randomUUID().replaceAll("-", "");
  await db.insert(CR).values({ id, studentId: viewer.user.id, mentorId, gapKey: gap || null, message });

  const [mentorUser] = await db.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, mentorId)).limit(1);
  if (mentorUser && (await notifyPrefs(mentorId)).emailRequests) {
    await sendEmail({
      to: mentorUser.email,
      subject: `${safeName(viewer.user.name)} would like a 15-minute chat`,
      preheader: gapName(gap) ? `A Penn State student needs help with ${gapName(gap)!.name}.` : "A Penn State student asked for your help.",
      heading: `${safeName(viewer.user.name)} would like a 15-minute chat`,
      body: [
        `Hi ${safeFirstName(mentorUser.name)},`,
        `${safeName(viewer.user.name)}, a Penn State student, found you through ${gapName(gap) ? `their gap report on ${gapName(gap)!.name}` : "the mentor directory"} and sent this:`,
      ],
      quote: { label: `Message from ${safeName(viewer.user.name)}`, text: message },
      cta: { label: "Accept or decline", url: `${appUrl()}/messages/${id}` },
      footnote: [
        "Accepting shares your email with this student. You'll never get more requests than your monthly limit.",
        `Turn off request emails (you'll still see requests in the app): ${unsubscribeUrl(mentorId, "requests")}`,
      ],
    }).catch((e) => console.error("[email] mentor notify failed", e));
  }
  await track(viewer, "mentor_request_sent", { mentorId, gap });
  return { ok: "Request sent. You'll get an email when they reply." };
}

export async function respondToRequest(requestId: string, accept: boolean) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in");
  const [r] = await db.select().from(CR).where(and(eq(CR.id, requestId), eq(CR.mentorId, viewer.user.id))).limit(1);
  if (!r || r.status !== "pending") redirect("/home");

  const now = new Date();
  await db.update(CR).set({ status: accept ? "accepted" : "declined", respondedAt: now }).where(eq(CR.id, requestId));

  // running average of response time (minutes) feeds the ranking's responsiveness signal
  const minutes = Math.max(1, Math.round((now.getTime() - r.createdAt.getTime()) / 60000));
  const [mp] = await db.select().from(MP).where(eq(MP.userId, viewer.user.id)).limit(1);
  if (mp) await db.update(MP).set({ responseMinutesAvg: mp.responseMinutesAvg == null ? minutes : Math.round(mp.responseMinutesAvg * 0.7 + minutes * 0.3) }).where(eq(MP.userId, viewer.user.id));

  const [student] = await db.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, r.studentId)).limit(1);
  if (student) {
    await sendEmail({
      to: student.email,
      subject: accept ? `${safeName(viewer.user.name)} accepted your request` : `Update on your request to ${safeName(viewer.user.name)}`,
      ...(accept
        ? {
            preheader: "Say hi and pick a time.",
            heading: `${safeName(viewer.user.name)} said yes`,
            body: [
              `Hi ${safeFirstName(student.name)},`,
              `${safeName(viewer.user.name)} agreed to a 15-minute chat. Say hi in your conversation on Gapcheck and pick a time within a few days, while it's fresh.`,
              "Come prepared: bring your gap report and one specific question you want answered.",
            ],
            cta: { label: "Open the conversation", url: `${appUrl()}/messages/${requestId}` },
          }
        : {
            preheader: "Other mentors who know this area are available.",
            heading: "Let's find you another mentor",
            body: [
              `Hi ${safeFirstName(student.name)},`,
              `${safeName(viewer.user.name)} can't take this one right now. That's normal, and it's about their schedule, not you. Other mentors know this area too.`,
            ],
            cta: { label: "Browse mentors", url: `${appUrl()}/mentors` },
          }),
    }).catch((e) => console.error("[email] student notify failed", e));
  }
  await track(viewer, accept ? "mentor_request_accepted" : "mentor_request_declined", { requestId, minutes });
  redirect(accept ? `/messages/${requestId}` : "/home");
}

export async function reportUser(_: ActionState, fd: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer.user) return { error: "Please sign in first." };
  const p = z.object({ target: z.string().min(1), reason: z.string().trim().min(10, "Tell us a bit more.").max(1000) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message };
  if (!(await limit("report", viewer.user.id, 10, 40))) return { error: "Too many reports. Please email us instead." };
  await db.insert(reports).values({ id: crypto.randomUUID().replaceAll("-", ""), reporterId: viewer.user.id, targetUserId: p.data.target, reason: p.data.reason });
  const admin = process.env.ADMIN_EMAIL;
  if (admin)
    await sendEmail({
      to: admin.trim(),
      subject: "New user report",
      preheader: "Someone reported a profile. Review within 24 hours.",
      heading: "A profile was reported",
      body: [`User ${p.data.target} was reported by ${safeName(viewer.user.name)}.`],
      quote: { label: "Reason", text: p.data.reason },
      cta: { label: "Review in admin", url: `${appUrl()}/admin` },
    }).catch(() => {});
  return { ok: "Thanks. We'll review this within 24 hours." };
}
