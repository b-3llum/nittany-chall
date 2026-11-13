import { and, eq, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getViewer } from "@/lib/identity";
import { markThreadRead } from "@/lib/messages";
import { clearTyping, setTyping } from "@/lib/notify";
import { rateLimit } from "@/lib/rate-limit";

const { connectionRequests: CR } = schema;

/** Small signals from an open conversation: { action: "read" } or { action: "typing" | "stopped" }. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const viewer = await getViewer();
  if (!viewer.user) return new Response(null, { status: 401 });
  const me = viewer.user.id;
  if (!rateLimit(`msgsig:${me}`, 600, 10 * 60 * 1000)) return new Response(null, { status: 429 });
  const [r] = await db.select({ id: CR.id }).from(CR).where(and(eq(CR.id, id), or(eq(CR.studentId, me), eq(CR.mentorId, me)))).limit(1);
  if (!r) return new Response(null, { status: 404 });

  const { action } = (await req.json().catch(() => ({}))) as { action?: string };
  if (action === "read") await markThreadRead(me, id);
  else if (action === "typing") setTyping(id, me);
  else if (action === "stopped") clearTyping(id, me);
  else return new Response(null, { status: 400 });
  return new Response(null, { status: 204 });
}
