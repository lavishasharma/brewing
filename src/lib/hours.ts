import opening_hours from "opening_hours";
import { CATEGORY_INFO, type Category } from "./categories";
import { toMinutes } from "./time";

/** Minutes after midnight on the day in question. `to` passes 1440 after midnight. */
export type OpenWindow = { from: number; to: number };

export type DayHours = {
  windows: OpenWindow[];
  /** False when nobody has published hours and we fall back to typical ones. */
  known: boolean;
};

type HoursSource = {
  category: Category;
  /** OpenStreetMap syntax, e.g. "Mo-Fr 10:00-22:00; Sa-Su 09:00-23:30". */
  openingHours: string | null;
  /** Stalls keep their event's hours. */
  event: { startsOn: string; endsOn: string; opensAt: string; closesAt: string } | null;
};

// Late-night places are still "today" until 6 am.
const LATEST = 30 * 60;

const parsed = new Map<string, opening_hours | null>();

function parse(value: string): opening_hours | null {
  let oh = parsed.get(value);
  if (oh === undefined) {
    try {
      const rules = withoutHolidays(value);
      oh = rules ? new opening_hours(rules, null) : null;
    } catch {
      oh = null; // Hand-typed map data is sometimes malformed.
    }
    parsed.set(value, oh);
  }
  return oh;
}

/**
 * The library knows no public holidays for India and gives up on any rule that
 * mentions them, so "Mo-Su 12:00-22:00; PH closed" is read as "Mo-Su 12:00-22:00".
 */
function withoutHolidays(value: string): string {
  return value
    .replace(/\b[PS]H,|,\s*[PS]H\b/g, "")
    .split(";")
    .filter((rule) => rule.trim() && !/^\s*[PS]H\b/.test(rule))
    .join(";");
}

/** When a spot is open on a given date. */
export function hoursOn(spot: HoursSource, date: string): DayHours {
  if (spot.event) {
    const { startsOn, endsOn, opensAt, closesAt } = spot.event;
    const running = date >= startsOn && date <= endsOn;
    return {
      known: true,
      windows: running ? [{ from: toMinutes(opensAt), to: toMinutes(closesAt) }] : [],
    };
  }

  const oh = spot.openingHours ? parse(spot.openingHours) : null;
  if (oh) {
    // The library reads local getters (getHours, getDay), so building the dates
    // from local parts makes "10:00" mean 10:00 in any server time zone.
    const [y, m, d] = date.split("-").map(Number);
    const midnight = new Date(y, m - 1, d);
    const minutes = (t: Date) => Math.round((t.getTime() - midnight.getTime()) / 60_000);
    const windows = oh
      .getOpenIntervals(midnight, new Date(y, m - 1, d + 1, LATEST / 60 - 24))
      .map(([from, to]) => ({ from: minutes(from), to: minutes(to) }))
      // Drop tomorrow's opening, e.g. a café that opens at 5 am.
      .filter((w) => w.from < 1440);
    return { known: true, windows };
  }

  return { known: false, windows: [CATEGORY_INFO[spot.category].typicalHours] };
}

/** Is it open from `from` to `to` without a break? */
export function isOpenFor(hours: DayHours, from: number, to: number): boolean {
  return hours.windows.some((w) => from >= w.from && to <= w.to);
}
