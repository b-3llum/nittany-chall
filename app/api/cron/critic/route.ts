import { timingSafeEqual } from "node:crypto";
import { runCritic } from "@/lib/critic";

/** Nightly question-bank review (droplet crontab, scripts/critic.sh): curl -H "Authorization: Bearer $CRON_SECRET" … */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret)))
    return new Response("unauthorized", { status: 401 });
  const result = await runCritic();
  console.info("[critic]", result);
  return Response.json(result);
}
