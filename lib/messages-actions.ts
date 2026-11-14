"use server";

import { and, eq, isNull, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { track } from "@/lib/events";
import { getViewer } from "@/lib/identity";
import { isOnline, notifyPrefs, unsubscribeUrl } from "@/lib/notify";
import { rateLimit } from "@/lib/rate-limit";
import { safeFirstName, safeName } from "@/lib/safe-name";

const { connectionRequests: CR, messages: M, user } = schema;
const appUrl = () => process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

export type SendState = { error?: string; sent?: number } | undefined;

export async function sendMessage(_: SendState, fd: FormData): Promise<SendState> {
  const viewer = await getViewer();
  if (!viewer.user) return { error: "Please sign in first." };
  const p = z.object({ requestId: z.string().min(1), body: z.string().trim().min(1, "Write a message first.").max(2000) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message };
  const me = viewer.user;
  if (!rateLimit(`msg:${me.id}`, 30, 10 * 60 * 1000)) return { error: "You're sending messages quickly. Wait a minute and try again." };

  const [r] = await db
    .select()
    .from(CR)
    .where(and(eq(CR.id, p.data.requestId), or(eq(CR.studentId, me.id), eq(CR.mentorId, me.id))))
    .limit(1);
  if (!r) return { error: "Conversation not found." };
  if (r.status !== "accepted") return { error: "You can message once the mentor accepts." };

  // Email the other person only for the first unread message, so a burst of messages is one email.
  const otherId = r.studentId === me.id ? r.mentorId : r.studentId;
  const alreadyUnread = await db.select({ id: M.id }).from(M).where(and(eq(M.requestId, r.id), eq(M.senderId, me.id), isNull(M.readAt))).limit(1);

  await db.insert(M).values({ id: crypto.randomUUID().replaceAll("-", ""), requestId: r.id, senderId: me.id, body: p.data.body });
  await track(viewer, "message_sent", { requestId: r.id });

  // No email when they're online (they get it live) or have turned message emails off.
  if (!alreadyUnread.length && !isOnline(otherId) && (await notifyPrefs(otherId)).emailMessages) {
    const [other] = await db.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, otherId)).limit(1);
    if (other)
      await sendEmail({
        to: other.email,
        subject: `New message from ${safeName(me.name)}`,
        preheader: p.data.body.slice(0, 90),
        heading: `${safeName(me.name)} sent you a message`,
        body: [`Hi ${safeFirstName(other.name)},`],
        quote: { label: `From ${safeName(me.name)}`, text: p.data.body },
        cta: { label: "Reply", url: `${appUrl()}/messages/${r.id}` },
        footnote: [`We email you only when you're not on ${appUrl().replace(/^https?:\/\//, "")}. Turn off message emails: ${unsubscribeUrl(otherId, "messages")}`],
      }).catch((e) => console.error("[email] message notify failed", e));
  }

  revalidatePath(`/messages/${r.id}`);
  revalidatePath("/messages");
  return { sent: Date.now() };
}
