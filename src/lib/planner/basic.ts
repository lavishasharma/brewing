/**
 * A planner without a language model: a beam search over time and place. It is
 * free and instant, so it has three jobs. It proves a request can be met before
 * any money is spent, it steps in when Claude is off or fails, and it is the
 * baseline the evaluation compares Claude against.
 */
import { CATEGORY_INFO, type Category } from "../categories";
import { walkingMinutes } from "../geo";
import { shortDate } from "../spot-text";
import { toClock } from "../time";
import type { Candidate } from "./candidates";
import type { Draft } from "./check";
import { type PlanRequest, planWindow } from "./request";

/** Partial plans kept after each stop. */
const BEAM = 120;
/** Of those, how many may end at the same place. Keeps the search from tunnelling. */
const PER_PLACE = 6;

/** When people usually want each kind of stop, in minutes after midnight. */
const BEST_HOURS: Record<Category, [number, number][]> = {
  cafe: [[9 * 60, 12.5 * 60], [15.5 * 60, 18.5 * 60]],
  restaurant: [[12.5 * 60, 14.75 * 60], [19.5 * 60, 22 * 60]],
  quick_bite: [[11 * 60, 21 * 60]],
  dessert: [[14 * 60, 22.5 * 60]],
  bar: [[17.5 * 60, 24.5 * 60]],
};

type Partial = {
  stops: { candidate: Candidate; arrive: number; stay: number; walk: number }[];
  leave: number;
  spend: number;
  score: number;
};

export function basicPlan(
  request: PlanRequest,
  candidates: Candidate[],
  areaName: string,
): Draft | null {
  // Prefer normal stays. If they do not fit the day, shorter ones may.
  const best = search(request, candidates, 1) ?? search(request, candidates, 0.6);
  if (!best) return null;
  return {
    title: title(request.wants, areaName),
    summary: `Open places close together around ${areaName}, in the order you asked for.`,
    stops: best.stops.map((stop, i) => ({
      ref: stop.candidate.ref,
      arrive: toClock(stop.arrive),
      stay: stop.stay,
      reason: reason(stop.candidate, stop.walk, i, areaName),
    })),
  };
}

function search(request: PlanRequest, candidates: Candidate[], pace: number): Partial | null {
  const day = planWindow(request);
  const stays = request.wants.map((want) => Math.round((CATEGORY_INFO[want].stay * pace) / 5) * 5);
  const cheapest = request.wants.map((want) =>
    Math.min(...candidates.filter((c) => c.spot.category === want).map((c) => c.spend)),
  );
  const sumFrom = (list: number[], i: number) => list.slice(i).reduce((a, b) => a + b, 0);

  let beam: Partial[] = [{ stops: [], leave: day.from, spend: 0, score: 0 }];
  for (const [i, want] of request.wants.entries()) {
    const latestArrival = day.to - sumFrom(stays, i);
    const moneyLeft = request.budget - sumFrom(cheapest, i + 1);
    const next: Partial[] = [];

    for (const partial of beam) {
      const last = partial.stops.at(-1)?.candidate;
      for (const candidate of candidates) {
        if (candidate.spot.category !== want) continue;
        if (partial.spend + candidate.spend > moneyLeft) continue;
        if (partial.stops.some((s) => s.candidate === candidate)) continue;
        const walk = last ? walkingMinutes(last.spot, candidate.spot) : 0;
        if (walk > request.maxWalk) continue;

        for (const arrive of arrivals(partial.leave + walk, latestArrival, candidate, stays[i])) {
          const idle = arrive - partial.leave - walk;
          next.push({
            stops: [...partial.stops, { candidate, arrive, stay: stays[i], walk }],
            leave: arrive + stays[i],
            spend: partial.spend + candidate.spend,
            score:
              partial.score +
              candidate.score -
              offHours(want, arrive) -
              walk * 0.05 -
              // A gap is time to wander. A long one costs a little, but less than
              // turning up at an odd hour: nobody wants a pub at 4 pm to save a wait.
              (i === 0 ? 0 : Math.max(0, idle - 45) * 0.008),
          });
        }
      }
    }
    beam = prune(next);
    if (beam.length === 0) return null;
  }
  return beam[0];
}

/** Go straight there, or leave it a while so that meals land at mealtimes. */
function* arrivals(earliest: number, latest: number, candidate: Candidate, stay: number) {
  const seen = new Set<number>();
  for (const delay of [0, 30, 60, 90, 120, 180, 240]) {
    for (const window of candidate.hours.windows) {
      const arrive = Math.ceil(Math.max(earliest + delay, window.from) / 5) * 5;
      if (arrive > latest || arrive + stay > window.to || seen.has(arrive)) continue;
      seen.add(arrive);
      yield arrive;
    }
  }
}

/** 0 at the usual time of day, growing with every hour away from it. */
function offHours(want: Category, arrive: number): number {
  const away = BEST_HOURS[want].map(([from, to]) => Math.max(from - arrive, arrive - to, 0));
  return Math.min(...away) * 0.02;
}

function prune(partials: Partial[]): Partial[] {
  const perPlace = new Map<Candidate, number>();
  const kept: Partial[] = [];
  for (const partial of partials.sort((a, b) => b.score - a.score)) {
    const place = partial.stops[partial.stops.length - 1].candidate;
    const count = perPlace.get(place) ?? 0;
    if (count >= PER_PLACE) continue;
    perPlace.set(place, count + 1);
    kept.push(partial);
    if (kept.length === BEAM) break;
  }
  return kept;
}

/** "From coffee to drinks around Lodhi Colony" */
function title(wants: Category[], areaName: string): string {
  const names = [...new Set(wants)].map((want) => CATEGORY_INFO[want].want.toLowerCase());
  const [first, second] = names;
  const text =
    names.length > 2 ? `From ${first} to ${names.at(-1)}` : second ? `${first} and ${second}` : first;
  return `${text[0].toUpperCase()}${text.slice(1)} around ${areaName}`;
}

/** Only facts we hold: this planner has no opinions. */
function reason(c: Candidate, walk: number, index: number, areaName: string): string {
  const facts: string[] = [];
  if (c.matched.length > 0) facts.push(`fits your mood (${c.matched.join(", ")})`);
  if (c.spot.event) facts.push(`only here until ${shortDate(c.spot.event.endsOn)}`);
  if (c.spot.logCount > 0) {
    facts.push(`logged on ${c.spot.logCount} ${c.spot.logCount === 1 ? "trail" : "trails"}`);
  }
  if (facts.length === 0) {
    facts.push(index === 0 ? `close to the middle of ${areaName}` : `${walk} min from the last stop`);
  }
  const text = facts.join(", ");
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}
