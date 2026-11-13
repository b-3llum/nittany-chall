"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { documentText } from "@/lib/ai/gemini";
import { db, schema } from "@/lib/db";
import { track } from "@/lib/events";
import { getViewer } from "@/lib/identity";
import { limit } from "@/lib/rate-limit";
import { analyzeResume } from "@/lib/resume";

const MAX_FILE = 5 * 1024 * 1024;
const MAX_TEXT = 20_000;

export type ResumeState = { ok?: boolean; error?: string } | undefined;

/** Upload a PDF or paste text: we extract the text, review it, and write interview questions about it. */
export async function saveResume(_: ResumeState, fd: FormData): Promise<ResumeState> {
  const viewer = await getViewer();
  if (!viewer.user) return { error: "Please sign in to add your resume." };
  if (!(await limit("resume", viewer.user.id, 6, 30))) return { error: "That's a lot of uploads this hour. Try again a bit later." };

  const file = fd.get("file");
  const pasted = String(fd.get("text") ?? "").trim();
  let text = pasted;
  let fileName: string | null = null;
  try {
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_FILE) return { error: "That file is over 5 MB. Try a smaller PDF, or paste the text." };
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const isText = file.type.startsWith("text/") || /\.(txt|md)$/i.test(file.name);
      if (!isPdf && !isText) return { error: "Upload a PDF or a text file, or paste the text instead." };
      fileName = file.name.slice(0, 200);
      text = isPdf ? await documentText({ mime: "application/pdf", base64: Buffer.from(await file.arrayBuffer()).toString("base64") }) : await file.text();
    }
    text = text.replace(/\u0000/g, "").trim().slice(0, MAX_TEXT);
    if (text.length < 150) return { error: file instanceof File && file.size ? "We couldn't read much text from that file. Try pasting it instead." : "Paste your full resume (at least a few lines)." };

    const { parsed, review, questions } = await analyzeResume(text);
    await db
      .insert(schema.resumes)
      .values({ userId: viewer.user.id, fileName, text, parsed, review, questions })
      .onDuplicateKeyUpdate({ set: { fileName, text, parsed, review, questions } });
    await track(viewer, "resume_reviewed", { score: review.score, source: fileName ? "file" : "paste" });
  } catch (e) {
    console.error("[resume]", e);
    return { error: "Our AI reviewer is busy for a moment. Please try again in a minute." };
  }
  revalidatePath("/profile");
  return { ok: true };
}

export async function deleteResume() {
  const viewer = await getViewer();
  if (!viewer.user) return;
  await db.delete(schema.resumes).where(eq(schema.resumes.userId, viewer.user.id));
  revalidatePath("/profile");
}

/** Forget what interviews learned about you (the warm-up profile). */
export async function clearInterviewProfile() {
  const viewer = await getViewer();
  if (!viewer.user) return;
  await db.delete(schema.candidateProfiles).where(eq(schema.candidateProfiles.owner, `u:${viewer.user.id}`));
  revalidatePath("/profile");
}
