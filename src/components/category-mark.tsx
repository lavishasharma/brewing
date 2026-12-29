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

const CATEGORY_GLASS: Record<Category, string> = {
  cafe: "var(--glass-cafe)",
  restaurant: "var(--glass-restaurant)",
  quick_bite: "var(--glass-quick-bite)",
  dessert: "var(--glass-dessert)",
  bar: "var(--glass-bar)",
};

/**
 * The roundel used everywhere: a circle for a place, a square for a stall.
 * Eight small panes, cut by lead, run around the icon, and spin when a light
 * reaches it on a trail.
 */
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
  const corner = kind === "place" ? "50%" : "12%";
  const lead = size > 48 ? 2 : 1.5;
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center border-lead"
      style={{
        width: size,
        height: size,
        borderWidth: lead,
        borderRadius: corner,
        background: `repeating-conic-gradient(from calc(3deg + var(--turn)), ${CATEGORY_GLASS[category]} 0 39deg, var(--lead) 39deg 45deg)`,
      }}
    >
      <span
        className="inline-flex size-[76%] items-center justify-center border-lead"
        style={{
          borderWidth: lead,
          borderRadius: corner,
          background: CATEGORY_COLOR[category],
          color: "var(--on-category)",
        }}
      >
        <Icon size={size * 0.46} strokeWidth={2.4} />
      </span>
    </span>
  );
}
