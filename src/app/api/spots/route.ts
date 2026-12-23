import type { NextRequest } from "next/server";
import { z } from "zod";
import { asUser } from "@/lib/db";
import { eventsAt } from "@/lib/queries/events";
import { searchSpots } from "@/lib/queries/spots";
import { isDate, todayInCity } from "@/lib/time";

const query = z.object({
  q: z.string().trim().max(80).default(""),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  date: z.string().refine(isDate).optional(),
});

/** Search for the "add a stop" box: places and stalls together, closest first. */
export async function GET(request: NextRequest) {
  const input = query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!input.success) return Response.json({ error: "Bad search" }, { status: 400 });
  const { q: text, lat, lng, date = todayInCity() } = input.data;
  const near = { lat, lng };

  const result = await asUser(null, async (q) => ({
    // Browsing stays close by; searching for a name covers the city.
    spots: await searchSpots(q, { text, near, date, radiusM: text ? 40_000 : 1500, limit: 12 }),
    events: await eventsAt(q, near, date),
  }));
  return Response.json(result);
}
