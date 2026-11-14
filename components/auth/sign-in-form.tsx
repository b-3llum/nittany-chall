"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Field } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

// same-site paths only: no "//host", "/\host" or control characters (browsers treat some of those as another host)
const safeNext = (n: string | undefined) => (n && /^\/(?![/\\])[^\\\u0000-\u001f]*$/.test(n) ? n : "/home");

export function SignInForm({ next }: { next?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim().toLowerCase();
    const password = String(fd.get("password") ?? "");
    setBusy(true);
    setError(null);
    const { error } = await authClient.signIn.email({ email, password, callbackURL: safeNext(next) });
    setBusy(false);
    if (error) {
      if (error.status === 403) {
        setUnverified(email);
        return setError("Please confirm your email first. We just sent you a new link.");
      }
      setShaking(true); // a wrong password is the one error worth exaggerating
      return setError("Wrong email or password.");
    }
    router.push(safeNext(next));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className={`flex flex-col gap-4 ${shaking ? "shake" : ""}`} onAnimationEnd={() => setShaking(false)} noValidate>
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      {error ? <p role="alert" className="t-small text-bad">{error}{unverified ? "" : ""}</p> : null}
      <Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      <p className="t-small text-ink-2">
        <Link className="link" href="/forgot-password">Forgot password?</Link>
        <span className="mx-2">·</span>
        New here? <Link className="link" href="/sign-up">Create an account</Link>
      </p>
    </form>
  );
}
