import { asUser } from "@/lib/db";
import { isUuid } from "@/lib/ids";
import { getPhoto } from "@/lib/queries/trails";
import { getViewer } from "@/lib/session";

/** Serves a photo to anyone who may see the trail it belongs to. */
export async function GET(_: Request, { params }: RouteContext<"/api/photos/[id]">) {
  const { id } = await params;
  const viewer = await getViewer();
  const photo = isUuid(id) ? await asUser(viewer?.id ?? null, (q) => getPhoto(q, id)) : null;
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": photo.mime,
      // Only the visitor's own browser may keep a copy: a trail can turn private.
      "Cache-Control": "private, max-age=3600",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
