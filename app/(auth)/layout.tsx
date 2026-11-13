import { SiteHeader } from "@/components/site-header";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="frame-glow flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-20 pt-6 md:pt-12">
        <div className="enter rounded-card border border-rule bg-paper p-6 shadow-[var(--shadow)] md:p-8">{children}</div>
      </main>
    </div>
  );
}
