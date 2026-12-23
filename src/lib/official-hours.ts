import { isClock } from "./time";

export const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
export type Day = (typeof DAYS)[number];

export const DAY_NAMES: Record<Day, string> = {
  Mo: "Mon", Tu: "Tue", We: "Wed", Th: "Thu", Fr: "Fri", Sa: "Sat", Su: "Sun",
};

/**
 * Owners fill in days and two times; the app stores OpenStreetMap syntax, so
 * official hours and map hours go through the same parser.
 */
export function composeHours(
  days: Day[],
  opensAt: string,
  closesAt: string,
): { value: string; error?: undefined } | { value?: undefined; error: string } {
  if (days.length === 0 && !opensAt && !closesAt) return { value: "" };
  if (days.length === 0) return { error: "Tick the days you are open." };
  if (!isClock(opensAt) || !isClock(closesAt)) return { error: "Add an opening and a closing time." };
  if (opensAt === closesAt) return { error: "The opening and closing times are the same." };
  const inOrder = DAYS.filter((d) => days.includes(d));
  return { value: `${inOrder.length === 7 ? "Mo-Su" : inOrder.join(",")} ${opensAt}-${closesAt}` };
}

/** Reads back what composeHours wrote, to fill the form again. */
export function readHours(value: string | undefined): { days: Day[]; opensAt: string; closesAt: string } {
  const match = /^(\S+) (\d\d:\d\d)-(\d\d:\d\d)$/.exec(value ?? "");
  if (!match) return { days: [], opensAt: "", closesAt: "" };
  const [, days, opensAt, closesAt] = match;
  return {
    days: days === "Mo-Su" ? [...DAYS] : DAYS.filter((d) => days.split(",").includes(d)),
    opensAt,
    closesAt,
  };
}
