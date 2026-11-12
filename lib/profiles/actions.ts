"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { TRACKS } from "@/lib/content/tracks";
import { db, schema } from "@/lib/db";
import { track } from "@/lib/events";
import { getViewer } from "@/lib/identity";
import type { Answers } from "@/lib/onboarding/registry";
import { loadOnboarding, saveOnboarding } from "@/lib/onboarding/store";

const { user, profiles, mentorProfiles, mentorExpertise, facultyProfiles } = schema;

async function requireUser() {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/start");
  return { viewer, me: viewer.user };
}

async function markDone(flag: keyof Answers) {
  const viewer = await getViewer();
  const rec = await loadOnboarding(viewer);
  rec.answers = { ...rec.answers, [flag]: true };
  await saveOnboarding(viewer, rec);
}

const url = z.string().trim().url().max(255).refine((u) => u.startsWith("https://"), "Use an https:// link").optional().or(z.literal(""));
const year = z.coerce.number().int().min(1960).max(2035).optional().or(z.literal("").transform(() => undefined));

export type FormState = { error?: string } | undefined;

const MentorProfile = z.object({
  title: z.string().trim().min(2).max(120),
  company: z.string().trim().min(2).max(120),
  kind: z.enum(["alum", "faculty", "volunteer"]),
  psuProgram: z.string().trim().max(160).optional(),
  gradYear: year,
  linkedinUrl: url,
  bio: z.string().trim().max(600).optional(),
});

export async function saveMentorProfile(_: FormState, fd: FormData): Promise<FormState> {
  const { viewer, me } = await requireUser();
  const p = MentorProfile.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: "Please fill in your title, company and how you're connected to Penn State." };
  const d = p.data;
  await db.update(user).set({ role: "mentor", status: "pending" }).where(eq(user.id, me.id));
  await db
    .insert(profiles)
    .values({ userId: me.id, headline: `${d.title} at ${d.company}`, psuProgram: d.psuProgram || null, gradYear: d.gradYear ?? null, linkedinUrl: d.linkedinUrl || null, bio: d.bio || null })
    .onDuplicateKeyUpdate({ set: { headline: `${d.title} at ${d.company}`, psuProgram: d.psuProgram || null, gradYear: d.gradYear ?? null, linkedinUrl: d.linkedinUrl || null, bio: d.bio || null } });
  await db
    .insert(mentorProfiles)
    .values({ userId: me.id, title: d.title, company: d.company, kind: d.kind })
    .onDuplicateKeyUpdate({ set: { title: d.title, company: d.company, kind: d.kind } });
  await markDone("mentorProfileDone");
  await track(viewer, "mentor_profile_saved");
  redirect("/start");
}

const validGap = (trackId: string, gap: string) => TRACKS.some((t) => t.id === trackId && gap in t.gaps);

export async function saveMentorExpertise(_: FormState, fd: FormData): Promise<FormState> {
  const { me } = await requireUser();
  const picks = fd
    .getAll("expertise")
    .map(String)
    .map((v) => v.split(":"))
    .filter(([t, g]) => t && g && validGap(t, g));
  if (!picks.length) return { error: "Pick at least one area." };
  await db.delete(mentorExpertise).where(eq(mentorExpertise.userId, me.id));
  await db.insert(mentorExpertise).values(picks.map(([trackId, gapKey]) => ({ userId: me.id, trackId, gapKey })));
  await markDone("mentorExpertiseDone");
  redirect("/start");
}

export async function saveMentorAvailability(_: FormState, fd: FormData): Promise<FormState> {
  const { me } = await requireUser();
  const cap = z.coerce.number().int().min(1).max(8).safeParse(fd.get("cap"));
  if (!cap.success) return { error: "Choose how many students per month." };
  await db.update(mentorProfiles).set({ monthlyCap: cap.data }).where(eq(mentorProfiles.userId, me.id));
  await markDone("mentorAvailabilityDone");
  redirect("/start");
}

/** From the mentor dashboard: change the monthly limit, or 0 to pause. */
export async function setMentorCap(fd: FormData) {
  const { me } = await requireUser();
  const cap = z.coerce.number().int().min(0).max(8).safeParse(fd.get("cap"));
  if (cap.success) await db.update(mentorProfiles).set({ monthlyCap: cap.data }).where(eq(mentorProfiles.userId, me.id));
  redirect("/home");
}

const FacultyProfile = z.object({
  department: z.string().trim().min(2).max(160),
  courses: z.string().trim().max(400).optional(),
});

export async function saveFacultyProfile(_: FormState, fd: FormData): Promise<FormState> {
  const { me } = await requireUser();
  const p = FacultyProfile.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: "Please add your department." };
  const courses = (p.data.courses ?? "").split(",").map((c) => c.trim()).filter(Boolean).slice(0, 12);
  await db.update(user).set({ role: "faculty" }).where(eq(user.id, me.id));
  await db
    .insert(facultyProfiles)
    .values({ userId: me.id, department: p.data.department, courses })
    .onDuplicateKeyUpdate({ set: { department: p.data.department, courses } });
  await markDone("facultyProfileDone");
  redirect("/start");
}

export async function acceptConduct() {
  const { me } = await requireUser();
  await db.insert(profiles).values({ userId: me.id, conductAcceptedAt: new Date() }).onDuplicateKeyUpdate({ set: { conductAcceptedAt: new Date() } });
  await markDone("conductAccepted");
  redirect("/start");
}
