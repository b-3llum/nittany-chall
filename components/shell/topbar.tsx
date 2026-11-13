"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { cx } from "@/components/ui";
import { isActive, Logo } from "./sidebar";
import type { NavGroup, ShellUser } from "./types";

const SUB: [RegExp, string][] = [
  [/^\/report\//, "Report"],
  [/^\/practice\/.+/, "Exercise"],
  [/^\/skills\/.+/, "Skill"],
  [/^\/messages\/.+/, "Conversation"],
  [/^\/u\//, "Mentor profile"],
];

export function Topbar({ groups, user }: { groups: NavGroup[]; user: ShellUser }) {
  const pathname = usePathname();
  const items = groups.flatMap((g) => g.items);
  const section = items.find((i) => isActive(pathname, i.href));
  const sub = SUB.find(([re]) => re.test(pathname))?.[1];
  const [mac, setMac] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- platform is only known after hydration
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), []);

  return (
    <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top,0px))] items-center gap-3 border-b pt-[env(safe-area-inset-top,0px)] md:h-14 md:pt-0 border-rule bg-paper/85 px-4 backdrop-blur md:top-2 md:rounded-t-[20px] md:px-6">
      <Link href={user ? "/home" : "/"} className="md:hidden" aria-label="Home"><Logo size={28} /></Link>
      <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-2 text-[14px]">
        <span className="hidden truncate text-ink-2 sm:inline">{user ? user.name.split(" ")[0] : "Guest"}</span>
        <Icon name="right" size={14} className="hidden text-ink-3 sm:inline" />
        {section ? (
          <Link href={section.href} className={cx("flex min-w-0 items-center gap-1.5", sub ? "text-ink-2 hover:text-ink" : "font-medium")}>
            <Icon name={section.icon} size={16} />
            <span className="truncate">{section.label}</span>
          </Link>
        ) : null}
        {sub ? (
          <>
            <Icon name="right" size={14} className="text-ink-3" />
            <span className="truncate font-medium">{sub}</span>
          </>
        ) : null}
      </nav>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("open-command"))}
        className="press hit flex h-9 items-center gap-2 rounded-full border border-rule bg-paper-2 pl-3 pr-2 text-[13px] text-ink-2 hover:text-ink"
        aria-label="Search pages and actions"
      >
        <Icon name="search" size={15} />
        <span className="hidden lg:inline">Search or jump to…</span>
        <kbd className="hidden rounded-md border border-rule bg-paper px-1.5 text-[11px] sm:inline">{mac ? "⌘" : "Ctrl"} K</kbd>
      </button>
      {!user ? (
        <>
          <Link href="/sign-in" className="press hit inline-flex h-9 items-center rounded-full px-3 text-[13px] font-medium text-ink-2 md:hidden">Sign in</Link>
          <Link href="/sign-up" className="press hit inline-flex h-9 items-center rounded-full bg-ink px-4 text-[13px] font-medium text-paper md:hidden">Sign up</Link>
        </>
      ) : null}
    </header>
  );
}
