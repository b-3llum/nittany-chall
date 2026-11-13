"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Sends one anonymous page-view ping per navigation for the admin analytics (see app/api/visit). */
export function VisitBeacon() {
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => {
    // only the first page of a visit has a meaningful external referrer
    const ref = first.current ? document.referrer : "";
    first.current = false;
    const body = JSON.stringify({ path: window.location.pathname + window.location.search, ref });
    try {
      if (!navigator.sendBeacon?.("/api/visit", new Blob([body], { type: "application/json" })))
        void fetch("/api/visit", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
    } catch {}
  }, [pathname]);
  return null;
}
