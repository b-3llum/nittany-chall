import type { IconName } from "@/components/icons";
import type { Tone } from "@/components/ui";
import type { PlanKind } from "@/lib/db/schema";

export const KIND_TONE: Record<PlanKind, Tone> = { interview: "lilac", drill: "sky", exercise: "peach", mentor: "mint", study: "lemon" };
export const KIND_ICON: Record<PlanKind, IconName> = { interview: "mic", drill: "bolt", exercise: "practice", mentor: "mentors", study: "book" };
export const KIND_NAME: Record<PlanKind, string> = { interview: "Mock interview", drill: "Drill", exercise: "Hands-on", mentor: "Mentor chat", study: "Study" };
