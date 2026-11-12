import type { IconName } from "@/components/icons";

export type NavItem = { href: string; label: string; icon: IconName; badge?: number; mobile?: boolean };
export type NavGroup = { label: string; items: NavItem[] };
export type ShellUser = { name: string; email: string; roleLabel: string } | null;
export type QuickAction = { label: string; hint?: string; icon: IconName; action: () => Promise<void> };
