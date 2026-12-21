/** "1 mentor" / "2 mentors" without hardcoded plural bugs. */
const rules = new Intl.PluralRules("en-US");
export function plural(n: number, one: string, other = `${one}s`) {
  return `${new Intl.NumberFormat("en-US").format(n)} ${rules.select(n) === "one" ? one : other}`;
}

/** Relative for the last week, absolute after that ("Nov 3"), so old items don't read "340 days ago". */
export function shortDate(d: Date, now = new Date()) {
  const days = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
  if (days < 1) return "Today";
  if (days < 2) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
}

/**
 * One scoring rule: only a full interview gets a readiness number. A mini interview (two answers) is too short for
 * a fair number, so everywhere it shows as an early read: a band, never "n/10".
 */
export const isScored = (mode: "mini" | "full") => mode === "full";

/** The words for a readiness level (0-10), used for early reads and next to scores. */
export function readinessBand(n: number) {
  return n >= 7 ? "Strong start" : n >= 5 ? "Solid basics" : n >= 3 ? "Getting there" : "Just starting";
}

// Words that stay capitalized mid-sentence: names of products, companies and methods in skill names.
const PROPER = new Set(["Windows", "Linux", "Python", "Excel", "Git", "Kubernetes", "Microsoft", "Active", "Directory", "Kerberos", "Lean", "Six", "Sigma", "NumPy", "PowerShell"]);

/**
 * A skill name ("SIEM Triage & Detection Logic") inside a sentence: ordinary words go lowercase, acronyms and names
 * stay ("SIEM triage & detection logic", "Windows log analysis", "MITRE ATT&CK & threat frameworks").
 */
export function midSentence(name: string) {
  return name
    .split(/(\s+)/)
    .map((w) => {
      const word = w.replace(/^\(/, "");
      if (PROPER.has(word.replace(/[^A-Za-z]/g, ""))) return w;
      // only a plain capitalized word is lowered: "Triage" yes; "SIEM", "A/B", "CI/CD", "pandas)" no
      return /^\(?[A-Z][a-z]+[,)]?$/.test(w) ? w.toLowerCase() : w;
    })
    .join("");
}
