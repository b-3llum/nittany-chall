"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Field } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

export function SignUpForm({ callbackURL = "/start", cta = "Create account" }: { callbackURL?: string; cta?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") ?? "").trim();
    const mail = String(fd.get("email") ?? "").trim().toLowerCase();
    const password = String(fd.get("password") ?? "");
    setError(null);
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    setState("busy");
    const { data, error } = await authClient.signUp.email({ name, email: mail, password, callbackURL });
    if (error) {
      setState("idle");
      setError(error.status === 422 || /exist/i.test(error.message ?? "") ? "An account with this email already exists. Try signing in." : error.message ?? "Sign-up failed.");
      return;
    }
    // no confirmation required: the account is signed in already, so go straight on (a full load picks up the new session)
    if (data?.token) return window.location.assign(callbackURL);
    setEmail(mail);
    setState("sent");
  }

  if (state === "sent")
    return (
      <div role="status" className="rounded-2xl bg-accent-soft p-5">
        <p className="t-card">Check your inbox</p>
        <p className="t-body mt-2">
          We sent a confirmation link to <strong className="break-anywhere font-medium">{email}</strong>. Open it on this device and
          you&apos;ll come right back here, with your report saved.
        </p>
      </div>
    );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Field label="First name" name="name" autoComplete="given-name" required maxLength={60} />
      <Field label="Email" name="email" type="email" autoComplete="email" required hint="Your PSU email works best." />
      <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." />
      {error ? <p role="alert" className="t-small text-bad">{error}</p> : null}
      <Button type="submit" disabled={state === "busy"}>{state === "busy" ? "Creating…" : cta}</Button>
      <p className="t-meta">
        By continuing you agree to the <Link className="link" href="/terms" target="_blank">Terms</Link> and <Link className="link" href="/privacy" target="_blank">Privacy</Link> page.
      </p>
      <p className="t-small text-ink-2">
        Already have an account? <Link className="link" href={`/sign-in?next=${encodeURIComponent(callbackURL)}`}>Sign in</Link>
      </p>
    </form>
  );
}
