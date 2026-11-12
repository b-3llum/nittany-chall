import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn(props: PageProps<"/sign-in">) {
  const { next } = await props.searchParams;
  return (
    <>
      <h1 className="t-title">Sign in</h1>
      <div className="mt-8"><SignInForm next={typeof next === "string" ? next : undefined} /></div>
    </>
  );
}
