import { CATEGORY_INFO, type Category } from "../categories";
import type { Query } from "../db/index";
import { type DayHours, hoursOn } from "../hours";
import { type Area, type NearbySpot, SPOT_COLUMNS, SPOT_JOINS } from "../queries/spots";
import { usuallyServes } from "./dishes";
import { type PlanRequest, planWindow } from "./request";

/** How far from the middle of the neighbourhood a plan may wander, in metres. */
const REACH_M = 2500;

/** Enough choice to be interesting, few enough to describe in one short prompt. */
export const MAX_CANDIDATES = 40;

export type PoolSpot = NearbySpot & {
  /** How many public trails stopped here. */
  logCount: number;
  /** Average rating out of 5, if anyone rated it. */
  rating: number | null;
  /** Average rupees per person, if anyone logged it. */
  averageSpend: number | null;
  /** What visitors said they had. */
  loggedItems: string[];
};

export type Candidate = {
  /** Short handle used in the prompt: "c01" to "c40". */
  ref: string;
  spot: PoolSpot;
  hours: DayHours;
  /** Expected rupees per person. */
  spend: number;
  /** Words from the visitor's mood that fit the name, cuisine or logs. */
  matched: string[];
  score: number;
};

/**
 * Every spot that could take part in a day around `area`. Run it as an anonymous
 * visitor: plans are shared between people, so private logs must not shape them.
 */
export function loadPool(
  q: Query,
  area: Area,
  request: Pick<PlanRequest, "date" | "wants">,
): Promise<PoolSpot[]> {
  const centre = "st_setsrid(st_makepoint($2::float8, $1::float8), 4326)::geography";
  return q<PoolSpot>(
    `select ${SPOT_COLUMNS}, round(st_distance(s.geog, ${centre}))::int as "distanceM",
            (select count(*)::int from stops p where p.spot_id = s.id) as "logCount",
            (select avg(p.rating)::float8 from stops p where p.spot_id = s.id) as rating,
            (select round(avg(p.spend))::int from stops p where p.spot_id = s.id) as "averageSpend",
            (select coalesce(jsonb_agg(distinct item), '[]'::jsonb)
               from stops p cross join unnest(p.items) as item
              where p.spot_id = s.id) as "loggedItems"
     from spots s ${SPOT_JOINS}
     where st_dwithin(s.geog, ${centre}, $3::float8)
       and s.category in (select jsonb_array_elements_text($4::text::jsonb))
       and (s.kind = 'place' or $5::text::date between e.starts_on and e.ends_on)
     order by s.id`,
    [area.lat, area.lng, REACH_M, JSON.stringify([...new Set(request.wants)]), request.date],
  );
}

/**
 * Drops what cannot work (closed, meat only for a vegetarian, stalls when they are
 * not wanted), ranks the rest and keeps an even share of each kind.
 */
export function pickCandidates(pool: PoolSpot[], request: PlanRequest, area: Area): Candidate[] {
  const words = moodWords(request.vibe);
  const byCategory = new Map<Category, Omit<Candidate, "ref">[]>();
  for (const spot of pool) {
    if (!request.wants.includes(spot.category)) continue;
    if (spot.kind === "kiosk" && !request.includeEvents) continue;
    if (request.diet === "vegetarian" && spot.veg === "no") continue;
    const hours = hoursOn(spot, request.date);
    if (!opensDuring(hours, request)) continue;

    const matched = matchWords(spot, words);
    const candidate = {
      spot,
      hours,
      spend: spot.averageSpend ?? CATEGORY_INFO[spot.category].spend,
      matched,
      score: rate(spot, hours, matched, request, area),
    };
    byCategory.set(spot.category, [...(byCategory.get(spot.category) ?? []), candidate]);
  }
  const queues = [...byCategory.values()].map((list) => list.sort((a, b) => b.score - a.score));

  // Deal them out like cards, so a street full of restaurants cannot crowd out the one bar.
  const picked: Omit<Candidate, "ref">[] = [];
  for (let round = 0; picked.length < MAX_CANDIDATES; round++) {
    const dealt = queues.flatMap((queue) => queue.slice(round, round + 1));
    if (dealt.length === 0) break;
    picked.push(...dealt);
  }
  return picked
    .slice(0, MAX_CANDIDATES)
    .map((candidate, i) => ({ ref: `c${String(i + 1).padStart(2, "0")}`, ...candidate }));
}

/** At least a quarter of an hour inside the visitor's day. */
function opensDuring(hours: DayHours, request: PlanRequest): boolean {
  const day = planWindow(request);
  return hours.windows.some((w) => Math.min(w.to, day.to) - Math.max(w.from, day.from) >= 15);
}

/** A plain ranking from facts we have. Higher is better. */
function rate(
  spot: PoolSpot,
  hours: DayHours,
  matched: string[],
  request: PlanRequest,
  area: Area,
): number {
  let score = 3 * matched.length;
  score += 0.4 * Math.min(spot.logCount, 5);
  if (spot.rating !== null) score += (spot.rating - 3) * 0.5;
  if (spot.kind === "kiosk") score += 1; // Here for a few days only.
  if (spot.isClaimed) score += 0.5;
  if (hours.known) score += 0.4;
  if (spot.cuisine.length > 0) score += 0.3;
  if (spot.isChain) score -= 1.5;
  if (request.diet === "vegetarian") {
    score += spot.veg === "only" ? 1 : spot.veg === "yes" ? 0.7 : 0;
  }
  score -= spot.distanceM / 2000 + Math.max(0, spot.distanceM - area.radiusM) / 400;
  return score;
}

const FILLER = new Set(
  `a an and any are around as at be but by can day do eat drink drinks easy evening few food for from
  get go good great have in into is it just like little lots love lovely lunch me meal more mood my
  nice of on one or our place places please really should so some somewhere something spot spots stop
  stops than that the then there things to try up us very walk want we were where with would you`
    .split(/\s+/),
);

/** The words of a mood worth looking for. Words after "no" or "without" are left out. */
export function moodWords(vibe: string): string[] {
  const words: string[] = [];
  let negated = false;
  for (const part of vibe.toLowerCase().match(/[\p{L}\p{N}]+|[,.;]/gu) ?? []) {
    if (/^[,.;]$/.test(part)) negated = false;
    else if (["no", "not", "without", "avoid", "skip", "except"].includes(part)) negated = true;
    else if (!negated && part.length >= 3 && !FILLER.has(part)) words.push(part.replace(/s$/, ""));
  }
  return [...new Set(words)];
}

function matchWords(spot: PoolSpot, words: string[]): string[] {
  if (words.length === 0) return [];
  const text = [spot.name, ...spot.cuisine, ...spot.loggedItems, spot.event?.name ?? ""]
    .join(" ")
    .toLowerCase();
  const tokens = text.match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.filter(
    (word) => tokens.some((token) => token.startsWith(word)) || usuallyServes(spot.cuisine, word),
  );
}
