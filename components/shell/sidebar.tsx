"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "@/components/icons";
import { ThemeSwitch, type Theme } from "@/components/theme-switch";
import { Avatar, cx } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { useLiveUnread } from "@/components/messages/live";
import type { NavGroup, ShellUser } from "./types";

export function isActive(pathname: string, href: string) {
  if (href === "/home") return pathname === "/home";
  if (href === "/interviews" && (pathname.startsWith("/report/") || pathname.startsWith("/interview/"))) return true;
  if (href === "/mentors" && pathname.startsWith("/u/")) return true;
  return pathname === href || pathname.startsWith(href + "/");
}

export function Sidebar({ groups, user, brand, theme }: { groups: NavGroup[]; user: ShellUser; brand: string; theme: Theme }) {
  const pathname = usePathname();
  const router = useRouter();
  const liveUnread = useLiveUnread();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col px-3 py-4 md:flex" aria-label="Main">
      <Link href={user ? "/home" : "/"} className="flex items-center gap-2.5 px-2 py-1">
        <Logo />
        <span className="text-[15px] font-semibold tracking-tight">{brand}</span>
      </Link>

      <nav className="scroll-quiet mt-6 flex flex-1 flex-col gap-6 overflow-y-auto">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="t-eyebrow px-3 pb-1.5">{g.label}</p>
            <ul className="flex flex-col gap-0.5">
              {g.items.map((i) => {
                const on = isActive(pathname, i.href);
                const badge = i.href === "/messages" && liveUnread != null ? liveUnread : i.badge;
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      aria-current={on ? "page" : undefined}
                      className={cx(
                        "press flex min-h-9 items-center gap-3 rounded-[10px] px-3 text-[14px]",
                        on ? "bg-paper font-medium text-ink shadow-[var(--shadow)]" : "text-ink-2 hover:bg-paper/60 hover:text-ink",
                      )}
                    >
                      <Icon name={i.icon} size={17} />
                      <span className="flex-1 truncate">{i.label}</span>
                      {badge ? (
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 text-[11px] font-semibold text-paper t-num">
                          {badge > 99 ? "99+" : badge}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-4 border-t border-rule pt-4">
        <div className="mb-4 px-2"><ThemeSwitch initial={theme} /></div>
        <p className="t-eyebrow px-3 pb-2">Account</p>
        {user ? (
          <div className="flex items-center gap-3 px-2">
            <Avatar name={user.name} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium">{user.name}</p>
              <p className="truncate text-[12px] text-ink-2">{user.roleLabel}</p>
            </div>
            <button
              type="button"
              aria-label="Sign out"
              title="Sign out"
              className="press inline-flex size-9 items-center justify-center rounded-full text-ink-2 hover:bg-paper hover:text-ink"
              onClick={async () => {
                await authClient.signOut();
                router.push("/");
                router.refresh();
              }}
            >
              <Icon name="logout" size={17} />
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2 px-2">
            <Link href="/sign-in" className="press flex min-h-9 items-center justify-center rounded-full bg-ink text-[13px] font-medium text-paper">Sign in</Link>
            <Link href="/start" className="press flex min-h-9 items-center justify-center rounded-full border border-rule bg-paper text-[13px] font-medium">Create free account</Link>
          </div>
        )}
      </div>
    </aside>
  );
}

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <span className="inline-flex items-center justify-center rounded-[9px] bg-ink text-paper" style={{ width: size, height: size }} aria-hidden>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
        <path d="M5 9v6M9.5 6v12M14.5 9v6M19 11v2" />
      </svg>
    </span>
  );
}
