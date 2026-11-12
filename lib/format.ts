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
