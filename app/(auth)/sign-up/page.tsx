import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/sign-up-form";

export const metadata: Metadata = { title: "Create your account" };

/** Direct sign-up, for people who want an account before (or without) the mock interview. */
export default function SignUp() {
  return (
    <>
      <h1 className="t-title">Create your free account</h1>
      <p className="t-body mt-2 text-ink-2">Next you&apos;ll pick your track and take a 3-minute mock interview, and your results save to your account.</p>
      <div className="mt-8"><SignUpForm callbackURL="/start" /></div>
    </>
  );
}
