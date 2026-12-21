import "server-only";
import { and, desc, eq, gt, gte, inArray, isNotNull } from "drizzle-orm";
import { emailVerificationRequired } from "@/lib/auth";
import { getTrack } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import { sendEmail } from "@/lib/email";

const { user, studentPrefs, events, interviewSessions: S, diagnoses: D } = schema;
const WEEK_MS = 6 * 24 * 3600 * 1000; // "weekly" with slack so a cron drift never double-sends

const TIMELINE_LINE: Record<string, string> = {
  two_weeks: "Your interview is close. A full mock interview this week is the best use of 12 minutes.",
  semester: "Your interview is this semester. One session this week keeps you on track.",
  later: "You have time, and steady beats cramming. One short session this week.",
  none: "No interview yet? This is the best time to close a gap before one shows up.",
};

/** Sends at most one reminder per opted-in student per week. Returns counts for the cron log. */
export async function sendWeeklyReminders(now = new Date()) {
  const appUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  const candidates = await db
    .select({ id: user.id, name: user.name, email: user.email, timeline: studentPrefs.timeline, pledge: studentPrefs.pledge, trackId: studentPrefs.trackId })
    .from(studentPrefs)
    .innerJoin(user, eq(user.id, studentPrefs.userId))
    .where(
      and(
        eq(studentPrefs.reminders, "on"),
        gt(studentPrefs.pledge, 0),
        // with email confirmation off (the default) nobody is ever verified: the opt-in itself is the consent then
        emailVerificationRequired() ? eq(user.emailVerified, true) : undefined,
        eq(user.status, "active"),
        eq(user.role, "student"),
      ),
    );
  if (!candidates.length) return { candidates: 0, sent: 0, skipped: 0, failed: 0 };

  const ids = candidates.map((c) => c.id);
  const recent = await db
    .select({ userId: events.userId })
    .from(events)
    .where(and(eq(events.name, "reminder_sent"), inArray(events.userId, ids), gte(events.createdAt, new Date(now.getTime() - WEEK_MS))));
  const already = new Set(recent.map((r) => r.userId));

  let sent = 0, failed = 0;
  for (const c of candidates) {
    if (already.has(c.id)) continue;
    const [last] = await db
      .select({ trackId: S.trackId, gap: D.primaryGap })
      .from(S)
      .innerJoin(D, eq(D.sessionId, S.id))
      .where(and(eq(S.userId, c.id), isNotNull(D.primaryGap)))
      .orderBy(desc(S.startedAt))
      .limit(1);
    const gapName = last ? getTrack(last.trackId)?.gaps[last.gap]?.concept_name : undefined;
    const first = c.name.split(" ")[0];
    const sessions = c.pledge === 1 ? "one session" : `${c.pledge} sessions`;
    try {
      await sendEmail({
        to: c.email,
        subject: gapName ? `This week: ${gapName}` : "Your practice plan this week",
        preheader: gapName ? `A 5-minute drill on ${gapName} is waiting.` : "Your weekly practice nudge.",
        heading: gapName ? `This week: ${gapName}` : "Your practice plan this week",
        body: [
          `Hi ${first},`,
          TIMELINE_LINE[c.timeline ?? "none"],
          ...(gapName ? [`Your current gap is ${gapName}. A fresh drill takes about 5 minutes.`] : []),
          `You planned ${sessions} a week.`,
        ],
        cta: { label: gapName ? "Start a drill" : "Start practicing", url: `${appUrl}/home` },
        footnote: [`Don't want these? Turn them off in settings: ${appUrl}/settings`],
      });
      await db.insert(events).values({ userId: c.id, name: "reminder_sent", props: { gap: last?.gap ?? null } });
      sent++;
    } catch (e) {
      console.error("[reminders] failed for", c.id, e);
      failed++;
    }
  }
  return { candidates: candidates.length, sent, skipped: already.size, failed };
}
