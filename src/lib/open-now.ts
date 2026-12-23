import { hoursOn } from "./hours";
import type { Spot } from "./queries/spots";
import { formatClock, minutesNowInCity, toClock, todayInCity } from "./time";

export type OpenState = {
  /** "Open until 11 pm" */
  text: string;
  isOpen: boolean;
  /** False when the hours are only a guess based on the kind of place. */
  known: boolean;
};

export function openNow(spot: Spot): OpenState {
  const hours = hoursOn(spot, todayInCity());
  const now = minutesNowInCity();
  const time = (minutes: number) => formatClock(toClock(minutes));
  const open = hours.windows.find((w) => now >= w.from && now < w.to);
  if (open) {
    const allDay = open.to - open.from >= 1440;
    return { text: allDay ? "Open all day" : `Open until ${time(open.to)}`, isOpen: true, known: hours.known };
  }
  const next = hours.windows.find((w) => w.from > now);
  return {
    text: next ? `Closed, opens at ${time(next.from)}` : "Closed for today",
    isOpen: false,
    known: hours.known,
  };
}
