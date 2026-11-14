import "server-only";
import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db, schema } from "@/lib/db";

const { connectionRequests: CR, user, profiles, mentorProfiles: MP, studentPrefs, interviewSessions: S, diagnoses: D } = schema;

export async function studentRequests(studentId: string) {
  const mentor = alias(user, "mentor");
  return db
    .select({
      id: CR.id,
      status: CR.status,
      gapKey: CR.gapKey,
      createdAt: CR.createdAt,
      mentorId: mentor.id,
      mentorName: mentor.name,
      mentorEmail: mentor.email,
      linkedin: profiles.linkedinUrl,
      title: MP.title,
      company: MP.company,
    })
    .from(CR)
    .innerJoin(mentor, eq(mentor.id, CR.mentorId))
    .leftJoin(profiles, eq(profiles.userId, CR.mentorId))
    .leftJoin(MP, eq(MP.userId, CR.mentorId))
    .where(eq(CR.studentId, studentId))
    .orderBy(desc(CR.createdAt));
}

export async function mentorInbox(mentorId: string) {
  const student = alias(user, "student");
  return db
    .select({
      id: CR.id,
      status: CR.status,
      gapKey: CR.gapKey,
      message: CR.message,
      createdAt: CR.createdAt,
      studentName: student.name,
      studentEmail: student.email,
      program: profiles.psuProgram,
    })
    .from(CR)
    .innerJoin(student, eq(student.id, CR.studentId))
    .leftJoin(profiles, eq(profiles.userId, CR.studentId))
    .where(eq(CR.mentorId, mentorId))
    .orderBy(desc(CR.createdAt))
    .limit(50);
}

export async function mentorStatus(userId: string) {
  const [row] = await db.select({ approvedAt: MP.approvedAt, cap: MP.monthlyCap }).from(MP).where(eq(MP.userId, userId)).limit(1);
  return row ?? null;
}

const MIN_GROUP = 3;

/** Faculty view: aggregate primary gaps across students who opted in to share (no individual data). */
export async function sharedGapStats() {
  const optedIn = db.select({ id: studentPrefs.userId }).from(studentPrefs).where(eq(studentPrefs.facultyShare, true));
  const rows = await db
    .select({ trackId: S.trackId, gap: D.primaryGap, n: sql<number>`count(distinct ${S.userId})` })
    .from(S)
    .innerJoin(D, eq(D.sessionId, S.id))
    .where(and(isNotNull(S.userId), inArray(S.userId, optedIn)))
    .groupBy(S.trackId, D.primaryGap);
  const [students] = await db.select({ n: sql<number>`count(*)` }).from(studentPrefs).where(eq(studentPrefs.facultyShare, true));
  // small counts could point to one person: only show a skill once at least MIN_GROUP students share it
  const shown = rows.map((r) => ({ ...r, n: Number(r.n) })).filter((r) => r.n >= MIN_GROUP);
  return { students: Number(students?.n ?? 0), rows: shown.sort((a, b) => b.n - a.n), minGroup: MIN_GROUP };
}
