import { shareImage, shareImageSize } from "@/lib/share-image";

export const alt = "brewing: food trails around New Delhi, drawn as metro lines";
export const size = shareImageSize;
export const contentType = "image/png";

export default function Image() {
  return shareImage({
    title: "Food trails around New Delhi",
    byline: "Café walks, pub crawls and festival stalls",
    stops: [
      { lat: 28.584, lng: 77.2, category: "cafe", kind: "place" },
      { lat: 28.584, lng: 77.209, category: "quick_bite", kind: "kiosk" },
      { lat: 28.589, lng: 77.214, category: "dessert", kind: "kiosk" },
      { lat: 28.589, lng: 77.225, category: "restaurant", kind: "place" },
      { lat: 28.583, lng: 77.232, category: "bar", kind: "place" },
    ],
  });
}
