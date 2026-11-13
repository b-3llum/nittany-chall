import type { IconName } from "@/components/icons";

export type NavItem = { href: string; label: string; icon: IconName; badge?: number; mobile?: boolean };
/**
 * A sidebar section. `collapsible` sections fold under a header (open when they hold the current page);
 * `account` sections render inside the user menu at the bottom of the sidebar instead of the main list.
 */
export type NavGroup = { label: string; items: NavItem[]; icon?: IconName; collapsible?: boolean; account?: boolean };
export type ShellUser = { name: string; email: string; roleLabel: string } | null;
/** `pendingText` is shown in a small status pill while the action runs (the palette itself closes right away). */
export type QuickAction = { label: string; hint?: string; icon: IconName; action: () => Promise<void>; pendingText?: string };
