import { Beer, Coffee, CookingPot, IceCreamCone, Utensils, type LucideIcon } from "lucide-react";
import type { Category } from "@/lib/categories";

export const CATEGORY_ICON: Record<Category, LucideIcon> = {
  cafe: Coffee,
  restaurant: Utensils,
  quick_bite: CookingPot,
  dessert: IceCreamCone,
  bar: Beer,
};

export const CATEGORY_COLOR: Record<Category, string> = {
  cafe: "var(--cafe)",
  restaurant: "var(--restaurant)",
  quick_bite: "var(--quick-bite)",
  dessert: "var(--dessert)",
  bar: "var(--bar)",
};

/** The station marker used everywhere: a circle for a place, a square for a stall. */
export function CategoryMark({
  category,
  kind,
  size = 36,
}: {
  category: Category;
  kind: "place" | "kiosk";
  size?: number;
}) {
  const Icon = CATEGORY_ICON[category];
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center ${
        kind === "place" ? "rounded-full" : "rounded-[22%]"
      }`}
      style={{
        width: size,
        height: size,
        background: CATEGORY_COLOR[category],
        color: "var(--on-category)",
      }}
    >
      <Icon size={size * 0.52} strokeWidth={2.25} />
    </span>
  );
}
