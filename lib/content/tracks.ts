import { z } from "zod";
import cybersecurity from "@/content/tracks/cybersecurity.json";
import softwareEngineering from "@/content/tracks/software_engineering.json";
import dataScience from "@/content/tracks/data_science.json";
import securityEngineering from "@/content/tracks/security_engineering.json";
import offensiveSecurity from "@/content/tracks/offensive_security.json";

const Gap = z.object({
  concept_name: z.string(),
  description: z.string(),
  sample_questions: z.array(z.string()),
  youtube_query: z.string(),
  youtube_url: z.string().url().optional(),
  resources: z.array(z.object({ title: z.string(), url: z.string().url() })),
});

const Exercise = z.object({
  id: z.string(),
  gap: z.string(),
  title: z.string(),
  scenario: z.string(),
  artifact: z.array(z.string()),
  task: z.string(),
  rubric: z.array(z.string()).min(2),
});

const Track = z
  .object({
    id: z.string(),
    name: z.string(),
    role: z.string(),
    enabled: z.boolean(),
    interview_questions: z.number().int().min(1).max(8),
    /** A fictional but specific professional: they introduce themselves and their background at the start. */
    interviewer: z.object({
      name: z.string(),
      full_name: z.string(),
      title: z.string(),
      company: z.string(),
      years: z.number().int(),
      background: z.string(),
      specialties: z.array(z.string()),
      style: z.string(),
      hiring_for: z.string(),
    }),
    gaps: z.record(z.string(), Gap),
    exercises: z.array(Exercise),
  })
  .superRefine((t, ctx) => {
    for (const e of t.exercises)
      if (!(e.gap in t.gaps)) ctx.addIssue({ code: "custom", message: `${t.id}: exercise ${e.id} has unknown gap ${e.gap}` });
  });

export type Track = z.infer<typeof Track>;
export type TrackGap = z.infer<typeof Gap>;
export type Exercise = z.infer<typeof Exercise>;

/** Tracks shown in the UI. Add a JSON file + one line here to add a track. */
const RAW: unknown[] = [cybersecurity, securityEngineering, offensiveSecurity, softwareEngineering, dataScience];

export const TRACKS: Track[] = RAW.map((t) => Track.parse(t));

/** Placeholder tiles for the roadmap (rendered as "coming soon"). */
export const UPCOMING_TRACKS = [
  { id: "ist", name: "Information Sciences & Technology", role: "IT Support / Systems Analyst" },
  { id: "supply_chain", name: "Supply Chain & MIS", role: "Business / Supply Chain Analyst" },
] as const;

export function getTrack(id: string): Track | undefined {
  return TRACKS.find((t) => t.id === id && t.enabled);
}

export function requireTrack(id: string): Track {
  const t = getTrack(id);
  if (!t) throw new Error(`Unknown or disabled track: ${id}`);
  return t;
}

export function exercisesForGap(track: Track, gap: string): Exercise[] {
  return track.exercises.filter((e) => e.gap === gap);
}

export function youtubeSearchUrl(query: string) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}
