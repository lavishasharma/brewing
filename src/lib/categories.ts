export const CATEGORIES = ["cafe", "restaurant", "quick_bite", "dessert", "bar"] as const;
export type Category = (typeof CATEGORIES)[number];

type CategoryInfo = {
  label: string;
  /** How the planner form names it: "Coffee", "A proper meal"... */
  want: string;
  /** Minutes people usually spend there. */
  stay: number;
  /** Rough rupees per person, used until visitors have logged real spends. */
  spend: number;
  /**
   * Typical hours in minutes after midnight, used only when nobody has published
   * the real ones. Past 1440 means after midnight.
   */
  typicalHours: { from: number; to: number };
};

export const CATEGORY_INFO: Record<Category, CategoryInfo> = {
  cafe: {
    label: "Café",
    want: "Coffee",
    stay: 45,
    spend: 350,
    typicalHours: { from: 10 * 60, to: 22 * 60 },
  },
  restaurant: {
    label: "Restaurant",
    want: "Proper meal",
    stay: 75,
    spend: 700,
    typicalHours: { from: 12 * 60, to: 23 * 60 },
  },
  quick_bite: {
    label: "Quick bite",
    want: "Street food",
    stay: 25,
    spend: 180,
    typicalHours: { from: 10 * 60, to: 22 * 60 },
  },
  dessert: {
    label: "Sweets & bakes",
    want: "Something sweet",
    stay: 25,
    spend: 200,
    typicalHours: { from: 10 * 60, to: 22 * 60 },
  },
  bar: {
    label: "Pub & bar",
    want: "Drinks",
    stay: 80,
    spend: 1100,
    typicalHours: { from: 13 * 60, to: 24 * 60 + 30 },
  },
};

export const isCategory = (value: unknown): value is Category =>
  CATEGORIES.includes(value as Category);
