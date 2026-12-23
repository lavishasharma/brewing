import type { NextRequest } from "next/server";
import { aiEnabled, claudeModel } from "@/lib/claude";
import { isCrossSite, problem, readPhoto } from "@/lib/http";
import { LimitError, LIMITS } from "@/lib/limits";
import { readMenu } from "@/lib/menu";
import { databaseMeter } from "@/lib/queries/ai-calls";
import { getViewer } from "@/lib/session";

export const maxDuration = 120;

/** Reads dishes and prices off a photo of a menu or bill. The photo is not kept. */
export async function POST(request: NextRequest) {
  if (isCrossSite(request)) return problem("Not allowed.", 403);
  if (!aiEnabled()) return problem("Reading menus is switched off on this copy of the site.", 404);
  const viewer = await getViewer();
  if (!viewer) return problem("Save a trail first.", 401);
  const photo = await readPhoto(request);
  if (photo instanceof Response) return photo;

  const meter = databaseMeter(viewer.id, claudeModel(), {
    purpose: "menu",
    perPerson: LIMITS.menusPerPersonPerDay,
    siteWide: LIMITS.menusPerDay,
    what: "menu photos",
  });
  try {
    const items = await readMenu(photo, meter, request.signal);
    if (!items) return problem("That photo could not be read this time. Type it in instead.", 502);
    if (items.length === 0) return problem("No dishes found. Try a closer, sharper photo.", 422);
    return Response.json({ items });
  } catch (error) {
    if (error instanceof LimitError) return problem(error.message, 429);
    throw error;
  }
}
