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
        text: `Hi ${user.name},\n\nReset your password here (link expires in 1 hour):\n${url}\n\nIf you didn't ask for this, ignore this email.`,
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
          text: `Hi ${user.name},\n\nConfirm your email to save your interview report:\n${url}\n\nSee you inside.`,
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

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
