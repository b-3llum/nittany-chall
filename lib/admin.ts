import "server-only";
import type { Viewer } from "@/lib/identity";

/** Admins: role=admin, or the bootstrap address in ADMIN_EMAIL (so the first admin needs no SQL). */
export async function isAdmin(viewer: Viewer) {
  if (!viewer.user?.emailVerified) return false;
  if (viewer.user.role === "admin") return true;
  const boot = process.env.ADMIN_EMAIL?.toLowerCase().trim();
  return !!boot && viewer.user.email.toLowerCase() === boot;
}
