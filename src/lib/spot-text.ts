import { CATEGORY_INFO, type Category } from "./categories";
import { formatDate } from "./time";

type Described = {
  category: Category;
  cuisine: string[];
  areaName: string | null;
  stallLabel: string | null;
  event: { name: string } | null;
};

/** "Quick bite · momos · Stall A3 at Winter Street Food Fest" */
export function describeSpot(spot: Described): string {
  const where = spot.event
    ? `${spot.stallLabel ? `Stall ${spot.stallLabel} at ` : "At "}${spot.event.name}`
    : spot.areaName;
  return [CATEGORY_INFO[spot.category].label, spot.cuisine.slice(0, 2).join(", "), where]
    .filter(Boolean)
    .join(" · ");
}

/** "23 Dec" */
export const shortDate = (date: string) => formatDate(date).replace(/^\w+, | \d{4}$/g, "");

export const rupees = (amount: number) => `₹${new Intl.NumberFormat("en-IN").format(amount)}`;
