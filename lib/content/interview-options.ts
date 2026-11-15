/** Interview setup choices (kept apart from the question bank so the client bundle stays small). */
export const LEVELS = [
  { value: 1, label: "Warm-up", hint: "Core concepts, friendly pace" },
  { value: 2, label: "Standard", hint: "A real internship screen" },
  { value: 3, label: "Stretch", hint: "Harder scenarios and follow-ups" },
] as const;
export type Level = 1 | 2 | 3;

/**
 * Who the interview is for. An internship screen asks the plain-English basics interviewers check students on
 * ("What is the OWASP Top 10?"), accepts clear high-level answers and grades against an intern bar.
 */
export const STYLES = [
  { value: "internship", label: "Internship", hint: "Basics in plain English" },
  { value: "standard", label: "Full-time / entry level", hint: "Deeper, adapts to you" },
] as const;
export type Style = (typeof STYLES)[number]["value"];

export const LENGTHS = [
  { value: 2, label: "Quick", hint: "2 questions · ~5 min" },
  { value: 4, label: "Standard", hint: "4 questions · ~12 min" },
  { value: 6, label: "Deep", hint: "6 questions · ~20 min" },
] as const;
