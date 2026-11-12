"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";

/** Two panes on desktop; on phones, the list OR the open conversation. */
export function MessagesFrame({ list, children }: { list: ReactNode; children: ReactNode }) {
  const inThread = /^\/messages\/.+/.test(usePathname());
  return (
    <div className="-mx-4 -mt-6 flex h-[calc(100dvh-56px-88px)] min-h-[420px] md:-mx-8 md:h-[calc(100dvh-16px-56px)] lg:divide-x lg:divide-rule">
      <div className={cx("w-full shrink-0 lg:block lg:w-[340px]", inThread && "hidden")}>{list}</div>
      <div className={cx("min-w-0 flex-1 lg:flex", inThread ? "flex" : "hidden")}>{children}</div>
    </div>
  );
}

export function ThreadLink({ href, children }: { href: string; children: ReactNode }) {
  const on = usePathname() === href;
  return (
    <Link href={href} aria-current={on ? "page" : undefined} className={cx("flex gap-3 rounded-xl px-3 py-3", on ? "bg-paper-2" : "hover:bg-paper-2/60")}>
      {children}
    </Link>
  );
}
