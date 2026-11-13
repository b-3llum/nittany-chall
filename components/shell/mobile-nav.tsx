"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { authClient } from "@/lib/auth-client";
import { ThemeSwitch, type Theme } from "@/components/theme-switch";
import { cx } from "@/components/ui";
import { isActive } from "./sidebar";
import { useLiveUnread } from "@/components/messages/live";
import type { NavGroup } from "./types";

/** Phone navigation: four primary tabs plus "More" (a bottom sheet with everything else). */
export function MobileNav({ groups, signedIn, theme }: { groups: NavGroup[]; signedIn: boolean; theme: Theme }) {
  const pathname = usePathname();
  const router = useRouter();
  const [more, setMore] = useState(false);
  // close the sheet on navigation (adjust state during render, not in an effect)
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMore(false);
  }
  const liveUnread = useLiveUnread();
  const badgeOf = (i: { href: string; badge?: number }) => (i.href === "/messages" && liveUnread != null ? liveUnread : i.badge ?? 0);
  const all = groups.flatMap((g) => g.items);
  const tabs = all.filter((i) => i.mobile).slice(0, 4);
  const moreBadge = all.filter((i) => !i.mobile).reduce((n, i) => n + badgeOf(i), 0);

  return (
    <>
      <nav aria-label="Tabs" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-paper/92 backdrop-blur md:hidden">
        <ul className="grid grid-cols-5">
          {tabs.map((t) => {
            const on = isActive(pathname, t.href);
            return (
              <li key={t.href}>
                <Link href={t.href} aria-current={on ? "page" : undefined} className={cx("press relative flex flex-col items-center gap-1 pb-1 pt-2.5 text-[11px]", on ? "text-ink" : "text-ink-3")}>
                  <Icon name={t.icon} size={21} />
                  <span className={on ? "font-medium" : ""}>{t.label}</span>
                  {badgeOf(t) ? <span className="absolute right-[calc(50%-18px)] top-1.5 size-2 rounded-full bg-rose" /> : null}
                </Link>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={() => setMore(true)} className="press relative flex w-full flex-col items-center gap-1 pb-1 pt-2.5 text-[11px] text-ink-3">
              <Icon name="more" size={21} strokeWidth={2.6} /* dots: heavier stroke so they optically match the line icons */ />
              <span>More</span>
              {moreBadge ? <span className="absolute right-[calc(50%-18px)] top-1.5 size-2 rounded-full bg-rose" /> : null}
            </button>
          </li>
        </ul>
      </nav>
      {more ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal aria-label="More">
          <button aria-label="Close" className="backdrop absolute inset-0 bg-ink/30" onClick={() => setMore(false)} />
          <div className="sheet pb-safe absolute inset-x-0 bottom-0 rounded-t-3xl bg-paper px-4 pt-3">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-rule" />
            {groups.map((g) => (
              <div key={g.label} className="mb-3">
                <p className="t-eyebrow px-2 pb-1">{g.label}</p>
                <ul className="grid grid-cols-3 gap-2">
                  {g.items.map((i) => (
                    <li key={i.href}>
                      <Link href={i.href} className={cx("press relative flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-[12px]", isActive(pathname, i.href) ? "bg-ink text-paper" : "bg-paper-2")}>
                        <Icon name={i.icon} size={20} />
                        {i.label}
                        {badgeOf(i) ? <span className="absolute right-2 top-2 size-2 rounded-full bg-rose" /> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="mb-3"><ThemeSwitch initial={theme} /></div>
            {signedIn ? (
              <button
                type="button"
                className="press mb-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-paper-2 text-[14px] text-ink-2"
                onClick={async () => {
                  await authClient.signOut();
                  router.push("/");
                  router.refresh();
                }}
              >
                <Icon name="logout" size={17} /> Sign out
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
