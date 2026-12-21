import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import "./globals.css";
import { VisitBeacon } from "@/components/visit-beacon";

// Self-hosted (SIL OFL 1.1): Bricolage Grotesque for headings, Hanken Grotesk for everything else.
const bricolage = localFont({
  src: "./fonts/BricolageGrotesque-Variable-latin.woff2",
  variable: "--font-bricolage",
  weight: "200 800",
  display: "swap",
});
const hanken = localFont({
  src: "./fonts/HankenGrotesk-Variable-latin.woff2",
  variable: "--font-hanken",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
  title: { default: "Gapcheck: find your interview gap", template: "%s | Gapcheck" },
  description:
    "Find the technical gap you'd get caught on in a real interview, prove it with a hands-on exercise, and close it with Penn State mentors.",
};

// Status bar matches the page top in each scheme; content can paint under the notch (padded via env()).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f2f9" },
    { media: "(prefers-color-scheme: dark)", color: "#15121f" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = (await cookies()).get("theme")?.value;
  return (
    <html lang="en" className={`${bricolage.variable} ${hanken.variable} h-full`} data-theme={theme === "light" || theme === "dark" ? theme : undefined}>
      <body className="min-h-full flex flex-col">
        {children}
        <VisitBeacon />
      </body>
    </html>
  );
}
