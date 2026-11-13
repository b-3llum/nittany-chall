import Link from "next/link";
import { Logo } from "@/components/shell/sidebar";
import { BRAND } from "@/lib/brand";

export function SiteHeader({ right }: { right?: React.ReactNode }) {
  return (
    <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 md:px-6">
      <Link href="/" className="flex items-center gap-2.5">
        <Logo />
        <span className="text-[15px] font-semibold tracking-tight">{BRAND.name}</span>
      </Link>
      <nav className="flex items-center gap-5 t-small">{right}</nav>
    </header>
  );
}
