import { afterEach, describe, expect, it } from "vitest";
import { distanceMeters, walkingMinutes } from "@/lib/geo";
import { hoursOn, isOpenFor } from "@/lib/hours";
import { composeHours, readHours } from "@/lib/official-hours";
import {
  addDays,
  formatClock,
  formatDateRange,
  isClock,
  isDate,
  toClock,
  toMinutes,
  todayInCity,
} from "@/lib/time";

const cafe = (openingHours: string | null) => ({ category: "cafe" as const, openingHours, event: null });

// 23 December 2026 is a Wednesday.
const WEDNESDAY = "2026-12-23";
const SUNDAY = "2026-12-27";

describe("clock and calendar", () => {
  it("uses Delhi's date even when the server is still on yesterday", () => {
    expect(todayInCity(new Date("2026-12-23T18:29:00Z"))).toBe("2026-12-23");
    expect(todayInCity(new Date("2026-12-23T18:31:00Z"))).toBe("2026-12-24");
  });

  it("wraps clocks after midnight", () => {
    expect(toMinutes("13:30")).toBe(810);
    expect(toClock(1470)).toBe("00:30");
    expect(formatClock("00:30")).toBe("12:30 am");
    expect(formatClock("12:00")).toBe("12 pm");
  });

  it("steps over month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(formatDateRange("2026-12-23", "2027-01-04")).toBe("23 Dec – 4 Jan");
  });

  it("tells real dates and clocks from look-alikes", () => {
    expect([isDate("2026-12-23"), isDate("2026-13-01"), isDate("23-12-2026")]).toEqual([true, false, false]);
    expect([isClock("09:05"), isClock("24:00"), isClock("9:05")]).toEqual([true, false, false]);
  });
});

describe("opening hours", () => {
  const serverZone = process.env.TZ;
  afterEach(() => {
    if (serverZone === undefined) delete process.env.TZ;
    else process.env.TZ = serverZone;
  });

  it("reads map hours for the right day of the week", () => {
    const hours = "Mo-Fr 10:00-22:00; Sa-Su 09:00-23:30";
    expect(hoursOn(cafe(hours), WEDNESDAY)).toEqual({ known: true, windows: [{ from: 600, to: 1320 }] });
    expect(hoursOn(cafe(hours), SUNDAY)).toEqual({ known: true, windows: [{ from: 540, to: 1410 }] });
  });

  it.each(["UTC", "Asia/Kolkata", "America/Los_Angeles"])("means the same on a server in %s", (zone) => {
    process.env.TZ = zone;
    expect(hoursOn(cafe("Mo-Su 10:00-22:00"), WEDNESDAY).windows).toEqual([{ from: 600, to: 1320 }]);
  });

  it("keeps a late night on the same day", () => {
    expect(hoursOn(cafe("Mo-Su 18:00-01:30"), WEDNESDAY).windows).toContainEqual({ from: 1080, to: 1530 });
  });

  it("has no hours on a closed day", () => {
    expect(hoursOn(cafe("Mo-Tu 10:00-22:00"), WEDNESDAY)).toEqual({ known: true, windows: [] });
  });

  it("falls back to typical hours, and says so", () => {
    expect(hoursOn(cafe(null), WEDNESDAY).known).toBe(false);
    expect(hoursOn(cafe("ask the owner!!"), WEDNESDAY).known).toBe(false);
  });

  it.each([
    ["Mo-Su 12:00-22:00; PH closed", 720, 1320],
    ["PH,Mo-Su 11:30-19:45", 690, 1185],
    ["Mo-Su,PH 10:00-22:30", 600, 1350],
  ])("reads %s, although India's holidays are unknown to the library", (hours, from, to) => {
    expect(hoursOn(cafe(hours), WEDNESDAY)).toEqual({ known: true, windows: [{ from, to }] });
  });

  it("treats hours that only cover holidays as unknown", () => {
    expect(hoursOn(cafe("PH open"), WEDNESDAY).known).toBe(false);
  });

  it("keeps a stall to its event", () => {
    const stall = {
      ...cafe(null),
      event: { startsOn: "2026-12-20", endsOn: "2026-12-24", opensAt: "12:00", closesAt: "22:00" },
    };
    expect(hoursOn(stall, WEDNESDAY).windows).toEqual([{ from: 720, to: 1320 }]);
    expect(hoursOn(stall, SUNDAY).windows).toEqual([]);
  });

  it("needs one unbroken window for a visit", () => {
    const hours = hoursOn(cafe("Mo-Su 12:00-15:00,19:00-23:00"), WEDNESDAY);
    expect(isOpenFor(hours, 780, 840)).toBe(true);
    expect(isOpenFor(hours, 880, 920)).toBe(false);
    expect(isOpenFor(hours, 780, 1200)).toBe(false);
  });

  it("round-trips what an owner enters", () => {
    const { value: text = null } = composeHours(["Tu", "We", "Th", "Fr", "Sa", "Su"], "11:00", "23:00");
    expect(hoursOn(cafe(text), WEDNESDAY)).toEqual({ known: true, windows: [{ from: 660, to: 1380 }] });
    expect(hoursOn(cafe(text), "2026-12-21")).toEqual({ known: true, windows: [] });
    expect(readHours(text ?? undefined)).toMatchObject({ opensAt: "11:00", closesAt: "23:00" });
  });
});

describe("walking", () => {
  it("is right about a distance we can check: Khan Market to India Gate, about 1.5 km", () => {
    const metres = distanceMeters({ lat: 28.60019, lng: 77.22661 }, { lat: 28.61291, lng: 77.22945 });
    expect(metres).toBeGreaterThan(1350);
    expect(metres).toBeLessThan(1550);
  });

  it("rounds up, so a plan never expects you to be faster than you are", () => {
    const here = { lat: 28.6, lng: 77.2 };
    expect(walkingMinutes(here, here)).toBe(0);
    expect(walkingMinutes(here, { lat: 28.6001, lng: 77.2 })).toBe(1);
  });
});
