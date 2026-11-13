import type { IconName } from "@/components/icons";

export type NavItem = { href: string; label: string; icon: IconName; badge?: number; mobile?: boolean };
export type NavGroup = { label: string; items: NavItem[] };
export type ShellUser = { name: string; email: string; roleLabel: string } | null;
/** `pendingText` is shown in a small status pill while the action runs (the palette itself closes right away). */
export type QuickAction = { label: string; hint?: string; icon: IconName; action: () => Promise<void>; pendingText?: string };
