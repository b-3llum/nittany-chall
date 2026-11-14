import "server-only";
import { and, eq, gt, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { MentorCandidate } from "./filters";

const { user, profiles, mentorProfiles: MP, mentorExpertise: ME, connectionRequests: CR } = schema;

export const monthStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

/** All approved, active mentors with expertise and this month's request load. Small N → rank in memory. */
export async function loadCandidates(): Promise<MentorCandidate[]> {
  const rows = await db
    .select({
      userId: user.id,
      name: user.name,
      title: MP.title,
      company: MP.company,
      kind: MP.kind,
      monthlyCap: MP.monthlyCap,
      responseMinutesAvg: MP.responseMinutesAvg,
      ratingSum: MP.ratingSum,
      ratingCount: MP.ratingCount,
      approvedAt: MP.approvedAt,
      psuProgram: profiles.psuProgram,
      gradYear: profiles.gradYear,
      linkedinUrl: profiles.linkedinUrl,
      bio: profiles.bio,
    })
    .from(MP)
    .innerJoin(user, eq(user.id, MP.userId))
    .leftJoin(profiles, eq(profiles.userId, MP.userId))
    // monthlyCap = 0 means the mentor paused: hidden from search until they resume.
    // ...and still a mentor (someone who later re-onboarded as faculty or a student drops out of search)
    .where(and(isNotNull(MP.approvedAt), eq(user.status, "active"), eq(user.role, "mentor"), gt(MP.monthlyCap, 0)));
  if (!rows.length) return [];

  const ids = rows.map((r) => r.userId);
  const [expertise, loads] = await Promise.all([
    db.select().from(ME).where(inArray(ME.userId, ids)),
    db
      .select({ mentorId: CR.mentorId, n: sql<number>`count(*)` })
      .from(CR)
      .where(and(inArray(CR.mentorId, ids), gte(CR.createdAt, monthStart()), inArray(CR.status, ["pending", "accepted"])))
      .groupBy(CR.mentorId),
  ]);
  const loadBy = new Map(loads.map((l) => [l.mentorId, Number(l.n)]));

  return rows.map((r) => ({
    ...r,
    approvedAt: r.approvedAt!,
    expertise: expertise.filter((e) => e.userId === r.userId).map((e) => ({ trackId: e.trackId, gapKey: e.gapKey })),
    loadThisMonth: loadBy.get(r.userId) ?? 0,
  }));
}

export async function loadMentor(userId: string) {
  return (await loadCandidates()).find((m) => m.userId === userId) ?? null;
}
