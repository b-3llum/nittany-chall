"use client";

import Link from "next/link";
import { Button } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-4 text-center">
      <h1 className="t-section">Something went wrong on our side.</h1>
      <p className="t-body text-ink-2">Your progress is saved. Try again, or head home.</p>
      <div className="flex justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <Link href="/home" className="inline-flex min-h-11 items-center px-4 t-label text-ink-2 hover:text-ink">Home</Link>
      </div>
    </main>
  );
}
