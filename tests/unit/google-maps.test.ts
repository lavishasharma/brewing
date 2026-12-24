import { describe, expect, it } from "vitest";
import { googleMapsUrl } from "@/lib/google-maps";

const place = {
  kind: "place",
  name: "Perch - Wine & Coffee Bar",
  areaName: "Khan Market",
  lat: 28.6003,
  lng: 77.2269,
  isSample: false,
} as const;

const queryOf = (url: string | null) => new URL(url!).searchParams.get("query");

describe("googleMapsUrl", () => {
  it("looks a place up by name and neighbourhood, whatever is in the name", () => {
    const url = googleMapsUrl(place);
    expect(url).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
    expect(queryOf(url)).toBe("Perch - Wine & Coffee Bar, Khan Market, New Delhi");
  });

  it("copes with a place outside every neighbourhood", () => {
    expect(queryOf(googleMapsUrl({ ...place, areaName: null }))).toBe(
      "Perch - Wine & Coffee Bar, New Delhi",
    );
  });

  it("points at the ground for a stall, and nowhere for a made-up one", () => {
    const stall = { ...place, kind: "kiosk" } as const;
    expect(queryOf(googleMapsUrl(stall))).toBe("28.6003,77.2269");
    expect(googleMapsUrl({ ...stall, isSample: true })).toBeNull();
  });
});
