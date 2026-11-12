import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const interTight = localFont({
  src: "./fonts/InterTight-Variable-latin.woff2",
  variable: "--font-inter-tight",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Team Pingu: interview gap coach", template: "%s · Team Pingu" },
  description:
    "Find the technical gap you'd get caught on in a real interview, prove it with a hands-on exercise, and close it with Penn State mentors.",
};

export const viewport: Viewport = { themeColor: "#1e407c" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${interTight.variable} h-full`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
