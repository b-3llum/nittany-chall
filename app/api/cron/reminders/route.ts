import { timingSafeEqual } from "node:crypto";
import { sendWeeklyReminders } from "@/lib/reminders";

/** Called weekly by the droplet's crontab: curl -H "Authorization: Bearer $CRON_SECRET" .../api/cron/reminders */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret)))
    return new Response("unauthorized", { status: 401 });
  const result = await sendWeeklyReminders();
  console.info("[reminders]", result);
  return Response.json(result);
}
