/**
 * Every date and time in the app is New Delhi wall-clock time, stored as plain
 * "YYYY-MM-DD" and "HH:MM" text. That keeps results identical whether the server
 * runs in Delhi or in UTC, which is what Vercel uses.
 */
const CITY_TIME_ZONE = "Asia/Kolkata";

export function todayInCity(now = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: CITY_TIME_ZONE }).format(now);
}

/** Minutes after midnight, right now, in the city. */
export function minutesNowInCity(now = new Date()): number {
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: CITY_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return toMinutes(clock);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "13:30" -> 810 */
export function toMinutes(clock: string): number {
  const [h, m] = clock.split(":").map(Number);
  return h * 60 + m;
}

/** 810 -> "13:30". Wraps after midnight, so 1470 -> "00:30". */
export function toClock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "13:30" -> "1:30 pm" */
export function formatClock(clock: string): string {
  const total = toMinutes(clock);
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  const suffix = h < 12 ? "am" : "pm";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour} ${suffix}` : `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "2026-12-23" -> "Wed, 23 Dec 2026" */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "23 Dec – 4 Jan" */
export function formatDateRange(from: string, to: string): string {
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const [a, b] = [from, to].map((d) => day.format(new Date(`${d}T00:00:00Z`)));
  return a === b ? a : `${a} – ${b}`;
}

export const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

export const isClock = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
