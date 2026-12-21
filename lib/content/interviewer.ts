import { midSentence } from "@/lib/format";

/**
 * How the interviewer is described in the interface: an AI with a personality, never a person with a job history
 * ("AI interviewer. Interviews like a SOC lead.").
 */
export function interviewerLine(iv: { title: string }) {
  const title = midSentence(iv.title);
  return `AI interviewer. Interviews like ${/^[aeiou]/i.test(title) ? "an" : "a"} ${title}.`;
}
