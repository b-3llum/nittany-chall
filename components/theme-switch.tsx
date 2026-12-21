"use client";

import { useState } from "react";
import { cx } from "@/components/ui";

export type Theme = "system" | "light" | "dark";
const OPTIONS: { key: Theme; label: string }[] = [
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
  { key: "system", label: "Auto" },
];

/** Light / Dark / Auto. Saved in a cookie so the server renders the right theme with no flash. */
/** Writes the choice to the cookie (read by the root layout) and the <html> attribute (instant switch). */
function applyTheme(t: Theme) {
  document.cookie = `theme=${t}; path=/; max-age=31536000; samesite=lax`;
  const root = document.documentElement;
  if (t === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", t);
}

export function ThemeSwitch({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);
  const pick = (t: Theme) => {
    setTheme(t);
    applyTheme(t);
  };
  return (
    <div role="radiogroup" aria-label="Theme" className="flex rounded-full border-[1.5px] border-control p-0.5 text-[15px]">
      {OPTIONS.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={theme === o.key}
          onClick={() => pick(o.key)}
          className={cx("press min-h-10 flex-1 rounded-full px-3 font-medium", theme === o.key ? "bg-surface text-ink" : "text-muted hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
