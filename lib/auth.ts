import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { ANON_COOKIE, anonCookieOptions, newAnonId } from "./anon-cookie";
import { db, schema } from "./db";
import { sendEmail } from "./email";
import { rateLimit } from "./rate-limit";
import { safeFirstName } from "./safe-name";

/**
 * Email confirmation at sign-up. Off by default: accounts work right away. REQUIRE_EMAIL_VERIFICATION=1 turns it back on
 * (the e2e suite does). Admin access always needs a confirmed address (lib/admin.ts), so ADMIN_EMAIL can't be claimed
 * by whoever signs up with it first: with confirmation off, mark the admin's account verified in the database.
 */
export const emailVerificationRequired = () => process.env.REQUIRE_EMAIL_VERIFICATION === "1";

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
    requireEmailVerification: emailVerificationRequired(),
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
    sendOnSignUp: emailVerificationRequired(),
    sendOnSignIn: emailVerificationRequired(),
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      // signing in again to an unverified account resends this: cap it per address, so nobody can use us to flood an inbox
      if (!rateLimit(`verify-mail:${user.email.toLowerCase()}`, 4, 24 * 3600_000)) {
        console.warn(`[email] verification for user ${user.id} skipped: daily cap reached`);
        return;
      }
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
  // better-auth's built-in limiter (on in production), tightened for the endpoints that send email
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
    customRules: {
      "/sign-up/email": { window: 3600, max: 10 },
      "/sign-in/email": { window: 60, max: 10 },
      "/send-verification-email": { window: 3600, max: 5 },
      "/request-password-reset": { window: 3600, max: 5 },
    },
  },
  hooks: {
    // Sign-out starts a new anonymous visitor: the old id now belongs to the account (claimed at sign-in), so keeping
    // it would make the next person on this device inherit, and be unable to write, that account's onboarding.
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-out") ctx.setCookie(ANON_COOKIE, newAnonId(), anonCookieOptions());
    }),
  },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;

const firstName = (name: string) => safeFirstName(name);

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
