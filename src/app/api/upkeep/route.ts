import { getDb } from "@/lib/db";
import { problem } from "@/lib/http";
import { keepSamplesCurrent } from "../../../../db/seed/upkeep";

/**
 * Vercel calls this once a day (see vercel.json) with CRON_SECRET in the header.
 * It keeps a sample festival running at all times. The visit also stops a free
 * Supabase project from being paused for inactivity.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return problem("This address is only for the daily upkeep.", 401);
  }
  const movedDays = await keepSamplesCurrent(await getDb());
  return Response.json({ movedDays });
}
