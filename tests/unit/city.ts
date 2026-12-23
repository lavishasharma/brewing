import type { Category } from "@/lib/categories";
import type { PoolSpot } from "@/lib/planner/candidates";
import type { PlanRequest } from "@/lib/planner/request";
import type { Area } from "@/lib/queries/spots";

/** A made-up neighbourhood for planner tests. Nothing here needs a database. */
export const area: Area = {
  id: "test-town",
  name: "Test Town",
  blurb: "Straight streets",
  lat: 28.6,
  lng: 77.2,
  radiusM: 600,
};

/** `east` and `north` are metres from the middle of the neighbourhood. */
export function spot(
  name: string,
  category: Category,
  opts: Partial<PoolSpot> & { east?: number; north?: number } = {},
): PoolSpot {
  const { east = 0, north = 0, ...rest } = opts;
  return {
    id: `id-${name}`,
    kind: "place",
    name,
    category,
    cuisine: [],
    lat: area.lat + north / 111_320,
    lng: area.lng + east / (111_320 * Math.cos((area.lat * Math.PI) / 180)),
    address: null,
    areaId: area.id,
    areaName: area.name,
    veg: null,
    isChain: false,
    isSample: false,
    isClaimed: false,
    openingHours: "Mo-Su 09:00-23:00",
    stallLabel: null,
    event: null,
    distanceM: Math.round(Math.hypot(east, north)),
    logCount: 0,
    rating: null,
    averageSpend: null,
    loggedItems: [],
    ...rest,
  };
}

export const festival = {
  id: "fest",
  name: "Winter Fest",
  startsOn: "2026-12-20",
  endsOn: "2026-12-27",
  opensAt: "12:00",
  closesAt: "22:00",
};

export const stall = (name: string, category: Category, opts: Parameters<typeof spot>[2] = {}) =>
  spot(name, category, { kind: "kiosk", event: festival, stallLabel: "A1", openingHours: null, ...opts });

export const request = (changes: Partial<PlanRequest> = {}): PlanRequest => ({
  areaId: area.id,
  date: "2026-12-23",
  start: "11:00",
  end: "21:00",
  budget: 3000,
  diet: "any",
  wants: ["cafe", "restaurant", "bar"],
  vibe: "",
  maxWalk: 15,
  includeEvents: true,
  ...changes,
});
