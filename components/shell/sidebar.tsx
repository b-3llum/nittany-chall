"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { ThemeSwitch, type Theme } from "@/components/theme-switch";
import { Avatar, cx } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { useLiveUnread } from "@/components/messages/live";
import type { NavGroup, NavItem, ShellUser } from "./types";

export function isActive(pathname: string, href: string) {
  if (href === "/home") return pathname === "/home";
  if (href === "/interviews" && (pathname.startsWith("/report/") || pathname.startsWith("/interview/"))) return true;
  if (href === "/mentors" && pathname.startsWith("/u/")) return true;
  return pathname === href || pathname.startsWith(href + "/");
}

const STORE = "nav-open";
const readOpen = (): Record<string, boolean> => {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
};

export function Sidebar({ groups, user, brand, theme }: { groups: NavGroup[]; user: ShellUser; brand: string; theme: Theme }) {
  const pathname = usePathname();
  const liveUnread = useLiveUnread();
  const badgeOf = (i: NavItem) => (i.href === "/messages" && liveUnread != null ? liveUnread : i.badge ?? 0);
  const main = groups.filter((g) => !g.account);
  const account = groups.find((g) => g.account);

  // A section is open if it holds the current page, or the person opened it (remembered per browser).
  const [manual, setManual] = useState<Record<string, boolean>>({});
  // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after hydration
  useEffect(() => setManual(readOpen()), []);
  const toggle = (label: string, now: boolean) =>
    setManual((m) => {
      const next = { ...m, [label]: !now };
      try {
        localStorage.setItem(STORE, JSON.stringify(next));
      } catch {}
      return next;
    });

  return (
    <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col px-3 py-4 md:flex" aria-label="Main">
      <Link href={user ? "/home" : "/"} className="flex items-center gap-2.5 px-2 py-1">
        <Logo />
        <span className="text-[15px] font-semibold tracking-tight">{brand}</span>
      </Link>

      <nav className="scroll-quiet mt-6 flex flex-1 flex-col gap-1 overflow-y-auto">
        {main.map((g) => {
          if (!g.collapsible)
            return (
              <div key={g.label} className={g.items.length > 1 ? "mt-3" : undefined}>
                {g.items.length > 1 ? <p className="t-eyebrow px-3 pb-1">{g.label}</p> : <p className="sr-only">{g.label}</p>}
                <ItemList items={g.items} pathname={pathname} badgeOf={badgeOf} />
              </div>
            );
          const here = g.items.some((i) => isActive(pathname, i.href));
          const open = here || (manual[g.label] ?? false);
          const total = g.items.reduce((n, i) => n + badgeOf(i), 0);
          const id = `nav-${g.label.toLowerCase()}`;
          return (
            <div key={g.label}>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => !here && toggle(g.label, open)}
                className={cx(
                  "press flex min-h-9 w-full items-center gap-3 rounded-[10px] px-3 text-[14px]",
                  here ? "font-medium text-ink" : "text-ink-2 hover:bg-paper/60 hover:text-ink",
                )}
              >
                {g.icon ? <Icon name={g.icon} size={17} /> : null}
                <span className="flex-1 text-left">{g.label}</span>
                {!open && total ? <Badge n={total} /> : null}
                <Icon name="down" size={14} className={cx("text-ink-3 transition-transform duration-200 ease-[var(--ease-out)]", open ? "rotate-180" : "")} />
              </button>
              {open ? (
                <div id={id} className="enter-soft ml-[18px] border-l border-rule pl-2">
                  <ItemList items={g.items} pathname={pathname} badgeOf={badgeOf} compact />
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="mt-4 border-t border-rule pt-3">
        {user ? (
          <AccountMenu user={user} items={account?.items ?? []} pathname={pathname} theme={theme} />
        ) : (
          <div className="flex flex-col gap-2 px-2">
            {account ? <ItemList items={account.items} pathname={pathname} badgeOf={badgeOf} compact /> : null}
            <div className="mb-1 mt-1"><ThemeSwitch initial={theme} /></div>
            <Link href="/sign-in" className="press hit flex min-h-9 items-center justify-center rounded-full bg-ink text-[13px] font-medium text-paper">Sign in</Link>
            <Link href="/sign-up" className="press hit flex min-h-9 items-center justify-center rounded-full border border-rule bg-paper text-[13px] font-medium">Create free account</Link>
          </div>
        )}
      </div>
    </aside>
  );
}

function ItemList({ items, pathname, badgeOf, compact }: { items: NavItem[]; pathname: string; badgeOf: (i: NavItem) => number; compact?: boolean }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((i) => {
        const on = isActive(pathname, i.href);
        const badge = badgeOf(i);
        return (
          <li key={i.href}>
            <Link
              href={i.href}
              aria-current={on ? "page" : undefined}
              className={cx(
                "press flex items-center gap-3 rounded-[10px] px-3",
                compact ? "min-h-8 text-[13.5px]" : "min-h-9 text-[14px]",
                on ? "bg-paper font-medium text-ink shadow-[var(--shadow)]" : "text-ink-2 hover:bg-paper/60 hover:text-ink",
              )}
            >
              {compact ? null : <Icon name={i.icon} size={17} />}
              <span className="flex-1 truncate">{i.label}</span>
              {badge ? <Badge n={badge} /> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Badge({ n }: { n: number }) {
  return (
    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 text-[11px] font-semibold text-paper t-num">
      {n > 99 ? "99+" : n}
    </span>
  );
}

/** The person's name opens a small menu: settings, admin, become a mentor, theme and sign out. */
function AccountMenu({ user, items, pathname, theme }: { user: NonNullable<ShellUser>; items: NavItem[]; pathname: string; theme: Theme }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // close on navigation (adjust state during render, not in an effect)
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      {open ? (
        <div role="menu" className="popover absolute inset-x-0 bottom-full mb-2 rounded-2xl border border-rule bg-paper p-2 shadow-[var(--shadow)] [--origin:bottom_center]">
          <ul className="flex flex-col gap-0.5">
            {items.map((i) => (
              <li key={i.href}>
                <Link
                  role="menuitem"
                  href={i.href}
                  prefetch={i.href === "/mentors/join" ? false : undefined}
                  className={cx("press flex min-h-9 items-center gap-3 rounded-[10px] px-3 text-[14px]", isActive(pathname, i.href) ? "bg-paper-2 font-medium" : "text-ink-2 hover:bg-paper-2 hover:text-ink")}
                >
                  <Icon name={i.icon} size={16} />
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="my-2 px-1"><ThemeSwitch initial={theme} /></div>
          <button
            type="button"
            role="menuitem"
            className="press flex min-h-9 w-full items-center gap-3 rounded-[10px] px-3 text-[14px] text-ink-2 hover:bg-paper-2 hover:text-ink"
            onClick={async () => {
              await authClient.signOut();
              router.push("/");
              router.refresh();
            }}
          >
            <Icon name="logout" size={16} /> Sign out
          </button>
        </div>
      ) : null}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="press flex w-full items-center gap-3 rounded-[12px] px-2 py-1.5 text-left hover:bg-paper/60"
      >
        <Avatar name={user.name} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-medium">{user.name}</span>
          <span className="block truncate text-[12px] text-ink-2">{user.roleLabel}</span>
        </span>
        <Icon name="down" size={14} className={cx("text-ink-3 transition-transform duration-200 ease-[var(--ease-out)]", open ? "" : "rotate-180")} />
      </button>
    </div>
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
