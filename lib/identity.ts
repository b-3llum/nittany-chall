import "server-only";
import { cookies } from "next/headers";
import { ANON_COOKIE } from "./anon-cookie";
import { getSession } from "./auth";

/** Placeholder when the proxy didn't run: never a real visitor's id, so never written to as one. */
export const MISSING_ANON = "missing-anon";

export type Viewer = {
  anonId: string;
  user: { id: string; name: string; email: string; role: string; emailVerified: boolean } | null;
};

/** Who is looking at this page: always an anon id, plus the user when signed in. */
export async function getViewer(): Promise<Viewer> {
  const [jar, session] = await Promise.all([cookies(), getSession().catch(() => null)]);
  const anonId = jar.get(ANON_COOKIE)?.value ?? MISSING_ANON;
  const raw = session?.user as (Viewer["user"] & Record<string, unknown>) | undefined;
  const u = raw && raw.status !== "suspended" ? raw : undefined;
  return {
    anonId,
    user: u ? { id: u.id, name: u.name, email: u.email, role: String(u.role ?? "student"), emailVerified: !!u.emailVerified } : null,
  };
}
