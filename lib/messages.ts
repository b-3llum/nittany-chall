import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { isTyping } from "@/lib/notify";

const { connectionRequests: CR, messages: M, user, mentorProfiles: MP, profiles } = schema;

export type Thread = {
  id: string;
  status: "pending" | "accepted" | "declined" | "expired";
  gapKey: string | null;
  createdAt: Date;
  iAmMentor: boolean;
  other: { id: string; name: string; email: string; subtitle: string };
  last: { body: string; at: Date; mine: boolean };
  unread: number;
};

/** Every mentor conversation the user is part of, newest activity first. */
export async function threadsFor(userId: string): Promise<Thread[]> {
  const reqs = await db.select().from(CR).where(or(eq(CR.studentId, userId), eq(CR.mentorId, userId))).orderBy(desc(CR.createdAt)).limit(100);
  if (!reqs.length) return [];
  const ids = reqs.map((r) => r.id);
  const otherIds = [...new Set(reqs.map((r) => (r.studentId === userId ? r.mentorId : r.studentId)))];

  const [people, mps, profs, msgs] = await Promise.all([
    db.select({ id: user.id, name: user.name, email: user.email }).from(user).where(inArray(user.id, otherIds)),
    db.select({ userId: MP.userId, title: MP.title, company: MP.company }).from(MP).where(inArray(MP.userId, otherIds)),
    db.select({ userId: profiles.userId, program: profiles.psuProgram, year: profiles.year }).from(profiles).where(inArray(profiles.userId, otherIds)),
    db.select().from(M).where(inArray(M.requestId, ids)).orderBy(asc(M.createdAt)),
  ]);

  const threads = reqs.flatMap((r): Thread[] => {
    const iAmMentor = r.mentorId === userId;
    const otherId = iAmMentor ? r.studentId : r.mentorId;
    const p = people.find((x) => x.id === otherId);
    if (!p) return [];
    const mp = mps.find((x) => x.userId === otherId);
    const pr = profs.find((x) => x.userId === otherId);
    const subtitle = iAmMentor ? pr?.program ?? "Penn State student" : mp ? `${mp.title} · ${mp.company}` : "Mentor";
    const mine = msgs.filter((m) => m.requestId === r.id);
    const lastMsg = mine.at(-1);
    return [
      {
        id: r.id,
        status: r.status,
        gapKey: r.gapKey,
        createdAt: r.createdAt,
        iAmMentor,
        other: { id: otherId, name: p.name, email: p.email, subtitle },
        last: lastMsg
          ? { body: lastMsg.body, at: lastMsg.createdAt, mine: lastMsg.senderId === userId }
          : { body: r.message, at: r.createdAt, mine: !iAmMentor },
        unread: mine.filter((m) => m.senderId !== userId && !m.readAt).length + (iAmMentor && r.status === "pending" ? 1 : 0),
      },
    ];
  });
  return threads.sort((a, b) => b.last.at.getTime() - a.last.at.getTime());
}

export async function loadThread(userId: string, requestId: string) {
  const [r] = await db.select().from(CR).where(and(eq(CR.id, requestId), or(eq(CR.studentId, userId), eq(CR.mentorId, userId)))).limit(1);
  if (!r) return null;
  const msgs = await db.select().from(M).where(eq(M.requestId, requestId)).orderBy(asc(M.createdAt));
  const opener = { id: `opener-${r.id}`, senderId: r.studentId, body: r.message, createdAt: r.createdAt };
  return { request: r, messages: [opener, ...msgs.map((m) => ({ id: m.id, senderId: m.senderId, body: m.body, createdAt: m.createdAt, readAt: m.readAt }))] };
}

export async function markThreadRead(userId: string, requestId: string) {
  await db.update(M).set({ readAt: new Date() }).where(and(eq(M.requestId, requestId), ne(M.senderId, userId), isNull(M.readAt)));
}

export type LiveMessage = { id: string; senderId: string; body: string; at: string };
export type LiveSnapshot = {
  unread: number;
  /** newest message sent to me (for pop-ups and browser notifications) */
  latest: { id: string; requestId: string; from: string; body: string; at: string } | null;
  thread?: { id: string; messages: LiveMessage[]; seenId: string | null; typing: boolean };
};

/**
 * What the live stream pushes: my unread count, my newest incoming message, and for the open conversation the
 * messages after `after`, the newest of my messages the other person has read, and whether they're typing.
 */
export async function liveSnapshot(userId: string, threadId: string | null, after: Date): Promise<LiveSnapshot> {
  const mine = or(eq(CR.studentId, userId), eq(CR.mentorId, userId));
  const [unread, [latest]] = await Promise.all([
    unreadTotal(userId),
    db
      .select({ id: M.id, requestId: M.requestId, body: M.body, at: M.createdAt, from: user.name })
      .from(M)
      .innerJoin(CR, eq(CR.id, M.requestId))
      .innerJoin(user, eq(user.id, M.senderId))
      .where(and(mine, ne(M.senderId, userId)))
      .orderBy(desc(M.createdAt))
      .limit(1),
  ]);
  const snap: LiveSnapshot = { unread, latest: latest ? { ...latest, body: latest.body.slice(0, 160), at: latest.at.toISOString() } : null };
  if (!threadId) return snap;

  const [r] = await db.select({ id: CR.id, studentId: CR.studentId, mentorId: CR.mentorId }).from(CR).where(and(eq(CR.id, threadId), mine)).limit(1);
  if (!r) return snap;
  const other = r.studentId === userId ? r.mentorId : r.studentId;
  const [fresh, [seen]] = await Promise.all([
    db.select().from(M).where(and(eq(M.requestId, threadId), gte(M.createdAt, after))).orderBy(asc(M.createdAt)).limit(100),
    db
      .select({ id: M.id })
      .from(M)
      .where(and(eq(M.requestId, threadId), eq(M.senderId, userId), isNotNull(M.readAt)))
      .orderBy(desc(M.createdAt))
      .limit(1),
  ]);
  snap.thread = {
    id: threadId,
    messages: fresh.map((m) => ({ id: m.id, senderId: m.senderId, body: m.body, at: m.createdAt.toISOString() })),
    seenId: seen?.id ?? null,
    typing: isTyping(threadId, other),
  };
  return snap;
}

/** Sidebar badge: unread messages to me, plus requests waiting for my answer if I mentor. */
export async function unreadTotal(userId: string) {
  const [[unread], [pending]] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)` })
      .from(M)
      .innerJoin(CR, eq(CR.id, M.requestId))
      .where(and(or(eq(CR.studentId, userId), eq(CR.mentorId, userId)), ne(M.senderId, userId), isNull(M.readAt))),
    db.select({ n: sql<number>`count(*)` }).from(CR).where(and(eq(CR.mentorId, userId), eq(CR.status, "pending"))),
  ]);
  return Number(unread?.n ?? 0) + Number(pending?.n ?? 0);
}
