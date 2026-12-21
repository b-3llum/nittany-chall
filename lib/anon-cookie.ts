/**
 * The anonymous visitor cookie: shared by the proxy (first visit), sign-out (a fresh id, so the next person on the
 * device doesn't inherit the account's claimed progress) and the onboarding actions. No server-only: proxy.ts imports it.
 */
export const ANON_COOKIE = "gc_anon";

export const anonCookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 180,
});

export const newAnonId = () => crypto.randomUUID();
