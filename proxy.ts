import { NextResponse, type NextRequest } from "next/server";

export const ANON_COOKIE = "gc_anon";

/** Gives every visitor a random anonymous id so the try-before-sign-up flow can be saved and later claimed. */
export function proxy(request: NextRequest) {
  if (request.cookies.has(ANON_COOKIE)) return NextResponse.next();

  const anon = crypto.randomUUID();
  request.cookies.set(ANON_COOKIE, anon); // visible to this request's server components
  const res = NextResponse.next({ request });
  res.cookies.set(ANON_COOKIE, anon, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return res;
}

export const config = {
  matcher: ["/((?!api/auth|api/cron|_next/static|_next/image|favicon.ico|icon.svg|fonts/).*)"],
};
