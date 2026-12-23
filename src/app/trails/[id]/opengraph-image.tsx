import SiteImage from "@/app/opengraph-image";
import { formatDistance, routeMeters } from "@/lib/geo";
import { isUuid } from "@/lib/ids";
import { getTrail } from "@/lib/queries/trails";
import { readPublic } from "@/lib/read";
import { shareImage, shareImageSize } from "@/lib/share-image";

export const alt = "The stops of this food trail, drawn as a metro line";
export const size = shareImageSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Read as a stranger: previews are fetched by other people's servers.
  const trail = isUuid(id) ? await readPublic((q) => getTrail(q, id, null)) : null;
  if (!trail?.stops.length) return SiteImage();
  const spots = trail.stops.map((stop) => stop.spot);
  return shareImage({
    title: trail.title,
    byline: [`By ${trail.authorName}`, trail.areaName].filter(Boolean).join(", "),
    facts: [
      `${spots.length} ${spots.length === 1 ? "stop" : "stops"}`,
      spots.length > 1 && formatDistance(routeMeters(spots)),
    ]
      .filter(Boolean)
      .join(", "),
    stops: spots,
  });
}
