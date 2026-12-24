import type { Spot } from "./queries/spots";

/**
 * A link that opens a spot in Google Maps, for directions, reviews and phone numbers.
 *
 * Places are looked up by name, so Google shows the business and not a bare pin.
 * When a name has several branches in one area, Google lists them. A stall is not
 * on Google, so its link points at the ground. Made-up stalls have no link.
 */
export function googleMapsUrl(
  spot: Pick<Spot, "kind" | "name" | "areaName" | "lat" | "lng" | "isSample">,
): string | null {
  if (spot.isSample) return null;
  const query =
    spot.kind === "kiosk"
      ? `${spot.lat},${spot.lng}`
      : [spot.name, spot.areaName, "New Delhi"].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query })}`;
}
