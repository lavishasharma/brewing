/**
 * The rules every plan has to pass, whoever wrote it. A language model is good at
 * choosing places that suit a mood and bad at arithmetic, so it proposes and this
 * file decides.
 */
import { walkingMinutes } from "../geo";
import { isOpenFor } from "../hours";
import { rupees } from "../spot-text";
import { isClock, toClock, toMinutes } from "../time";
import type { Candidate } from "./candidates";
import { type PlanRequest, planWindow } from "./request";

/** What a planner proposes. */
export type Draft = {
  title: string;
  summary: string;
  stops: { ref: string; arrive: string; stay: number; reason: string }[];
};

export type ScheduledStop = {
  candidate: Candidate;
  /** Minutes after midnight on the day of the plan. */
  arrive: number;
  leave: number;
  /** Minutes on foot from the previous stop. */
  walk: number;
  reason: string;
};

export type ProblemCode =
  | "count" | "unknown" | "repeat" | "category" | "closed" | "walk" | "late" | "budget";

export type Problem = { code: ProblemCode; text: string };

export type Checked = { stops: ScheduledStop[]; problems: Problem[]; cautions: string[] };

const roundUp = (minutes: number) => Math.ceil(minutes / 5) * 5;

/** "10:00-22:00", with "next day" where a window runs past midnight. */
export function windowText(hours: Candidate["hours"]): string {
  return hours.windows
    .map((w) => `${toClock(w.from)}-${toClock(w.to)}${w.to > 1440 ? " next day" : ""}`)
    .join(" and ");
}

/**
 * Works out the real timeline, then lists every broken rule. Times may only move
 * later, to allow for the walk or for a place that has not opened yet. Places are
 * never swapped.
 */
export function checkPlan(request: PlanRequest, candidates: Candidate[], draft: Draft): Checked {
  const byRef = new Map(candidates.map((c) => [c.ref, c]));
  const day = planWindow(request);
  const problems: Problem[] = [];
  const cautions: string[] = [];
  const stops: ScheduledStop[] = [];
  const used = new Set<string>();

  if (draft.stops.length !== request.wants.length) {
    problems.push({
      code: "count",
      text: `The plan has ${draft.stops.length} stops, but ${request.wants.length} were asked for (${request.wants.join(", ")}).`,
    });
  }

  for (const [i, stop] of draft.stops.entries()) {
    const n = i + 1;
    const candidate = byRef.get(stop.ref);
    if (!candidate) {
      problems.push({ code: "unknown", text: `Stop ${n}: ${stop.ref} is not in the list.` });
      continue;
    }
    const { spot, hours } = candidate;
    const label = `Stop ${n} (${stop.ref}, ${spot.name})`;

    if (used.has(stop.ref)) {
      problems.push({ code: "repeat", text: `${label} is used more than once.` });
    }
    used.add(stop.ref);

    const want = request.wants[i];
    if (want && spot.category !== want) {
      problems.push({ code: "category", text: `${label} is a ${spot.category}, but stop ${n} has to be a ${want}.` });
    }

    const previous = stops.at(-1);
    const walk = previous ? walkingMinutes(previous.candidate.spot, spot) : 0;
    if (walk > request.maxWalk) {
      problems.push({
        code: "walk",
        text: `${label} is a ${walk} min walk from the previous stop. The limit is ${request.maxWalk} min.`,
      });
    }

    let arrive = Math.max(previous ? previous.leave + walk : day.from, wantedMinute(stop.arrive, day));
    const opensLater = hours.windows.find((w) => arrive < w.to);
    if (opensLater) arrive = Math.max(arrive, opensLater.from);
    arrive = roundUp(arrive);
    const leave = arrive + Math.min(240, Math.max(10, Math.round(stop.stay)));

    if (!isOpenFor(hours, arrive, leave)) {
      problems.push({
        code: "closed",
        text: `${label} is open ${windowText(hours)}, but the plan is there from ${toClock(arrive)} to ${toClock(leave)}.`,
      });
    }
    stops.push({ candidate, arrive, leave, walk, reason: stop.reason });
  }

  const last = stops.at(-1);
  if (last && last.leave > day.to) {
    problems.push({
      code: "late",
      text: `With walking and opening times the plan ends at ${toClock(last.leave)}, after ${request.end}. Shorten stays or start earlier.`,
    });
  }

  const spend = totalSpend(stops);
  if (spend > request.budget) {
    problems.push({
      code: "budget",
      text: `The stops add up to ${rupees(spend)} per person. The budget is ${rupees(request.budget)}.`,
    });
  }

  const unsureHours = stops.filter((s) => !s.candidate.hours.known);
  if (unsureHours.length > 0) {
    cautions.push(
      `Nobody has confirmed the hours of ${names(unsureHours)}. The plan assumes typical ones, so call ahead.`,
    );
  }
  if (request.diet === "vegetarian") {
    const unsureVeg = stops.filter((s) => s.candidate.spot.veg === null);
    if (unsureVeg.length > 0) {
      cautions.push(`Check that ${names(unsureVeg)} can serve you: nobody has confirmed vegetarian options.`);
    }
  }
  return { stops, problems, cautions };
}

export const totalSpend = (stops: ScheduledStop[]) =>
  stops.reduce((sum, stop) => sum + stop.candidate.spend, 0);

/** Reads "HH:MM" as a minute of the plan's day, so "00:30" in a late plan means after midnight. */
function wantedMinute(clock: string, day: { from: number; to: number }): number {
  if (!isClock(clock)) return day.from;
  const minute = toMinutes(clock);
  return minute < day.from && minute + 1440 <= day.to ? minute + 1440 : minute;
}

function names(stops: ScheduledStop[]): string {
  const list = stops.map((s) => s.candidate.spot.name);
  return new Intl.ListFormat("en-GB").format(list);
}
