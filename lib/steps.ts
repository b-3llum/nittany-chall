/**
 * Splits task text written inline ("1) What happened? 2) What next?") into its numbered steps. Also handles
 * "1." numbering and one-step-per-line text. Returns a single item when the text isn't a numbered list.
 */
export function splitSteps(text: string): string[] {
  const t = text.trim();
  const lines = t.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const numbered = /(?:^|\s)\d{1,2}[.)]\s+/g;
  const marks = [...t.matchAll(numbered)];
  if (marks.length >= 2 && /^\d{1,2}[.)]\s/.test(t)) {
    return t
      .split(/(?:^|\s)\d{1,2}[.)]\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (lines.length >= 2) return lines.map((l) => l.replace(/^(?:[-*•]|\d{1,2}[.)])\s+/, ""));
  return [t];
}
