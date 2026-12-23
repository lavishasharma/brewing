import { CATEGORY_INFO } from "../categories";
import type { Area } from "../queries/spots";
import { rupees } from "../spot-text";
import { formatClock, toClock } from "../time";
import { basicPlan } from "./basic";
import { pickCandidates, type PoolSpot } from "./candidates";
import { type PlanRequest, planWindow } from "./request";

export type Idea = { label: string; change: Partial<PlanRequest> };

/**
 * When nothing fits, tries one change at a time and returns those that would
 * work, so the visitor gets a way forward instead of "no results". Each kind of
 * change is offered once, as small as it can be.
 */
export function ideasThatFit(pool: PoolSpot[], request: PlanRequest, area: Area, max = 3): Idea[] {
  const found: Idea[] = [];
  for (const kind of ideas(request)) {
    const smallest = kind.find(({ change }) => {
      const relaxed = { ...request, ...change };
      return basicPlan(relaxed, pickCandidates(pool, relaxed, area), area.name) !== null;
    });
    if (smallest) found.push(smallest);
    if (found.length === max) break;
  }
  return found;
}

/** One list per kind of change, from the smallest change to the biggest. */
function* ideas(request: PlanRequest): Generator<Idea[]> {
  const { from, to } = planWindow(request);

  yield [15, 20, 30]
    .filter((maxWalk) => maxWalk > request.maxWalk)
    .map((maxWalk) => ({ label: `Allow ${maxWalk}-minute walks`, change: { maxWalk } }));

  yield [1.25, 1.5, 2, 3, 4, 5, 6]
    .map((more) => Math.ceil((request.budget * more) / 100) * 100)
    .filter((budget) => budget <= 50_000)
    .map((budget) => ({ label: `Raise the budget to ${rupees(budget)}`, change: { budget } }));

  // Not past 1 am or before 8 am: the city is mostly closed.
  yield [to + 60, to + 120, to + 180]
    .filter((minute) => minute <= 25 * 60)
    .map(toClock)
    .map((end) => ({ label: `Stay out until ${formatClock(end)}`, change: { end } }));

  yield [from - 60, from - 120]
    .filter((minute) => minute >= 8 * 60)
    .map(toClock)
    .map((start) => ({ label: `Start at ${formatClock(start)}`, change: { start } }));

  if (!request.includeEvents) {
    yield [{ label: "Include festival stalls", change: { includeEvents: true } }];
  }

  yield [...new Set(request.wants)]
    .map((want) => ({ want, wants: request.wants.filter((other) => other !== want) }))
    .filter(({ wants }) => wants.length > 0)
    .map(({ want, wants }) => ({
      label: `Leave out “${CATEGORY_INFO[want].want.toLowerCase()}”`,
      change: { wants },
    }));
}
