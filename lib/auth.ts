import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { db, schema } from "./db";
import { sendEmail } from "./email";

export const auth = betterAuth({
  appName: "Team Pingu",
  baseURL: process.env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: "mysql",
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  user: {
    additionalFields: {
      // input:false → users can't pick "admin" at sign-up; role is set by our onboarding action.
      role: { type: "string", defaultValue: "student", input: false },
      status: { type: "string", defaultValue: "active", input: false },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    sendResetPassword: async ({ user, url }) => {
      console.info(`[email] password reset requested for user ${user.id}`);
      await sendEmail({
        to: user.email,
        subject: "Reset your password",
        preheader: "This link expires in 1 hour.",
        heading: "Reset your password",
        body: [`Hi ${firstName(user.name)},`, "Someone (hopefully you) asked to reset your password. The link below works for 1 hour."],
        cta: { label: "Choose a new password", url },
        footnote: ["Didn't ask for this? You can ignore this email. Your password won't change."],
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      try {
        await sendEmail({
          to: user.email,
          subject: "Confirm your email",
          preheader: "One click and your interview report is saved.",
          heading: "Confirm your email",
          body: [
            `Hi ${firstName(user.name)},`,
            "Confirm your email to save your interview report, unlock the hands-on exercise, and meet Penn State mentors.",
          ],
          cta: { label: "Confirm my email", url },
          footnote: ["Open this link on the device you used to sign up.", "Didn't sign up? You can ignore this email."],
        });
        console.info(`[email] verification sent to user ${user.id}`);
      } catch (e) {
        console.error(`[email] verification FAILED for user ${user.id}:`, e);
        throw e;
      }
    },
  },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "there";
}

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
