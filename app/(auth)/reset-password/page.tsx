"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, Field } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

function ResetForm() {
  const token = useSearchParams().get("token");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!token) return <p className="t-body mt-8">This link is invalid or expired. <Link className="link" href="/forgot-password">Request a new one</Link>.</p>;
  if (done) return <p className="t-body mt-8">Password updated. <Link className="link" href="/sign-in">Sign in</Link>.</p>;
  return (
    <form
      className="mt-8 flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const newPassword = String(new FormData(e.currentTarget).get("password") ?? "");
        if (newPassword.length < 8) return setError("Use at least 8 characters.");
        const { error } = await authClient.resetPassword({ newPassword, token });
        if (error) return setError("This link is invalid or expired.");
        setDone(true);
      }}
    >
      <Field label="New password" name="password" type="password" autoComplete="new-password" required minLength={8} error={error ?? undefined} />
      <Button type="submit">Update password</Button>
    </form>
  );
}

export default function ResetPassword() {
  return (
    <>
      <h1 className="t-title">Choose a new password</h1>
      <Suspense>
        <ResetForm />
      </Suspense>
    </>
  );
}
