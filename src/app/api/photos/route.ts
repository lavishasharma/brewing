import type { NextRequest } from "next/server";
import { asSystem, asUser } from "@/lib/db";
import { isCrossSite, problem, readPhoto } from "@/lib/http";
import { isUuid } from "@/lib/ids";
import { LIMITS } from "@/lib/limits";
import { addPhoto } from "@/lib/queries/trails";
import { getViewer } from "@/lib/session";

/** Adds a photo to one of the visitor's own stops. The body is the image itself. */
export async function POST(request: NextRequest) {
  if (isCrossSite(request)) return problem("Not allowed.", 403);
  const viewer = await getViewer();
  if (!viewer) return problem("Save a trail first.", 401);

  const stopId = request.nextUrl.searchParams.get("stop");
  if (!isUuid(stopId)) return problem("That stop is no longer there.", 404);
  const photo = await readPhoto(request);
  if (photo instanceof Response) return photo;

  const [{ total }] = await asSystem((q) =>
    q<{ total: number }>(
      "select coalesce(sum(octet_length(bytes)), 0)::float8 as total from photos",
    ),
  );
  if (total + photo.bytes.length > LIMITS.allPhotoBytes) {
    return problem("The demo has run out of photo space.", 507);
  }

  const result = await asUser(viewer.id, async (q) => {
    const [stop] = await q<{ photos: number }>(
      `select (select count(*)::int from photos p where p.stop_id = s.id) as photos
       from stops s join trails t on t.id = s.trail_id
       where s.id = $1::text::uuid and t.user_id = $2::text::uuid`,
      [stopId, viewer.id],
    );
    if (!stop) return { error: "That stop is no longer there.", status: 404 };
    if (stop.photos >= LIMITS.photosPerStop) {
      return { error: `A stop can have up to ${LIMITS.photosPerStop} photos.`, status: 409 };
    }
    return { id: await addPhoto(q, { stopId, ...photo }) };
  });
  return "id" in result
    ? Response.json({ id: result.id }, { status: 201 })
    : problem(result.error, result.status);
}
