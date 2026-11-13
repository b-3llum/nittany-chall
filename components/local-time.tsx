"use client";

import { useEffect, useState } from "react";

const FORMATS: Record<string, Intl.DateTimeFormatOptions> = {
  "day-time": { weekday: "short", hour: "numeric", minute: "2-digit" },
  "date-time": { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
  time: { hour: "numeric", minute: "2-digit" },
};

/** Renders a timestamp in the viewer's own time zone (server output is a stable placeholder). */
export function LocalTime({ iso, format = "date-time", fallback }: { iso: string; format?: keyof typeof FORMATS; fallback?: string }) {
  const [text, setText] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the viewer's time zone is only known after hydration
  useEffect(() => setText(new Intl.DateTimeFormat(undefined, FORMATS[format]).format(new Date(iso))), [iso, format]);
  return <time dateTime={iso}>{text ?? fallback ?? ""}</time>;
}
