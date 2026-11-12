"use client";

import { useState } from "react";
import { Button, Field } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <h1 className="t-title">Reset your password</h1>
      {sent ? (
        <p role="status" className="t-body mt-8 rounded-2xl bg-accent-soft p-5">
          If an account exists for that email, a reset link is on its way.
        </p>
      ) : (
        <form
          className="mt-8 flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const email = String(new FormData(e.currentTarget).get("email") ?? "").trim().toLowerCase();
            await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
            setBusy(false);
            setSent(true);
          }}
        >
          <Field label="Email" name="email" type="email" autoComplete="email" required />
          <Button type="submit" disabled={busy}>Send reset link</Button>
        </form>
      )}
    </>
  );
}
