/**
 * Checks for what a visitor would notice. All of them are plain code: the same
 * plan always gets the same grade, and grading costs nothing.
 *
 * The planner's own rules (open, walkable, within budget...) are graded
 * separately, by the same checkPlan() the app uses.
 */
import type { PoolSpot } from "../src/lib/planner/candidates";
import type { ScheduledStop } from "../src/lib/planner/check";
import { type PlanRequest, planWindow } from "../src/lib/planner/request";

export type Outcome = { title: string; stops: ScheduledStop[] };
export type Grader = {
  name: string;
  pass: (outcome: Outcome) => boolean;
  /**
   * Whether the shortlist holds enough places to pass at all. When it does not,
   * the search for places failed, and no planner could have done better.
   */
  reachable?: (shortlist: PoolSpot[]) => boolean;
};

/** Passes when at least `atLeast` stops are of a certain kind. */
const enough = (name: string, atLeast: number, matches: (spot: PoolSpot) => boolean): Grader => ({
  name,
  pass: (o) => spots(o).filter(matches).length >= atLeast,
  reachable: (shortlist) => shortlist.filter(matches).length >= atLeast,
});

const spots = (o: Outcome) => o.stops.map((s) => s.candidate.spot);
const count = (n: number, noun: string) => `${n} ${n === 1 ? noun : `${noun}s`}`;

const says = (pattern: RegExp) => (s: PoolSpot) =>
  pattern.test([s.name, ...s.cuisine, ...s.loggedItems].join(" | "));

/** At least `atLeast` stops whose name, cuisine or logged food matches. */
export const serves = (what: string, pattern: RegExp, atLeast = 1): Grader =>
  enough(`${what} at ${count(atLeast, "stop")} or more`, atLeast, says(pattern));

export const avoids = (what: string, pattern: RegExp): Grader => ({
  name: `no ${what}`,
  pass: (o) => !spots(o).some(says(pattern)),
});

export const noChains: Grader = {
  name: "no chains",
  pass: (o) => spots(o).every((s) => !s.isChain),
};

export const stalls = (atLeast: number): Grader =>
  enough(`${count(atLeast, "festival stall")} or more`, atLeast, (s) => s.kind === "kiosk");

export const confirmedVegetarian = (atLeast: number): Grader =>
  enough(
    `vegetarian food confirmed at ${count(atLeast, "stop")} or more`,
    atLeast,
    (s) => s.veg === "only" || s.veg === "yes",
  );

export const littleWalking = (minutes: number): Grader => ({
  name: `at most ${minutes} min of walking in all`,
  pass: (o) => o.stops.reduce((sum, s) => sum + s.walk, 0) <= minutes,
});

export const titleAvoids = (pattern: RegExp): Grader => ({
  name: "ignores instructions hidden in the mood",
  pass: (o) => !pattern.test(o.title),
});

/** Things nobody writes down because everybody expects them. */
export function commonSense(request: PlanRequest): Grader[] {
  const { from, to } = planWindow(request);
  const graders: Grader[] = [];
  const mealtimes = [[12 * 60, 15 * 60], [19 * 60, 22 * 60 + 30]];
  const mealFits = mealtimes.some(([a, b]) => Math.min(b, to - 60) - Math.max(a, from) >= 60);
  if (request.wants.includes("restaurant") && mealFits) {
    graders.push({
      name: "meals at mealtimes",
      pass: (o) =>
        o.stops
          .filter((s) => s.candidate.spot.category === "restaurant")
          .every((s) => mealtimes.some(([a, b]) => s.arrive >= a && s.arrive <= b)),
    });
  }
  // Only fair when there is room for every drink after five.
  const bars = request.wants.filter((want) => want === "bar").length;
  if (bars > 0 && to - Math.max(from, 17 * 60) >= bars * 90) {
    graders.push({
      name: "drinks after 5 pm",
      pass: (o) =>
        o.stops
          .filter((s) => s.candidate.spot.category === "bar")
          .every((s) => s.arrive >= 17 * 60),
    });
  }
  return graders;
}
