/** Interview setup choices (kept apart from the question bank so the client bundle stays small). */
export const LEVELS = [
  { value: 1, label: "Warm-up", hint: "Core concepts, friendly pace" },
  { value: 2, label: "Standard", hint: "A real internship screen" },
  { value: 3, label: "Stretch", hint: "Harder scenarios and follow-ups" },
] as const;
export type Level = 1 | 2 | 3;

export const LENGTHS = [
  { value: 2, label: "Quick", hint: "2 questions · ~5 min" },
  { value: 4, label: "Standard", hint: "4 questions · ~12 min" },
  { value: 6, label: "Deep", hint: "6 questions · ~20 min" },
] as const;
