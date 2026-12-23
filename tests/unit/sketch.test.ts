import { describe, expect, it } from "vitest";
import { trails } from "../../db/seed/samples";
import places from "../../db/seed/places.json";
import { sketchRoute } from "@/lib/sketch";

const box = { width: 320, height: 150, padding: 20 };
const byId = new Map(places.places.map((p) => [p.id, p]));

describe("sketchRoute", () => {
  it("handles trails that are empty or have one stop", () => {
    expect(sketchRoute([], box)).toEqual([]);
    expect(sketchRoute([{ lat: 28.6, lng: 77.2 }], box)).toEqual([{ x: 160, y: 75 }]);
  });

  it("keeps the direction of travel: north is up, east is right", () => {
    const [a, b] = sketchRoute([{ lat: 28.6, lng: 77.2 }, { lat: 28.6, lng: 77.21 }], box);
    expect(b.x).toBeGreaterThan(a.x);
    const tall = { width: 150, height: 320, padding: 20 };
    const [c, d] = sketchRoute([{ lat: 28.6, lng: 77.2 }, { lat: 28.61, lng: 77.2 }], tall);
    expect(d.y).toBeLessThan(c.y);
  });

  it("separates stops that share a location", () => {
    const here = { lat: 28.6, lng: 77.2 };
    const points = sketchRoute([here, here, here, here], box);
    const keys = new Set(points.map((p) => `${p.x},${p.y}`));
    expect(keys.size).toBe(4);
  });

  it.each(trails.map((t) => [t.title, t] as const))("draws a readable line for %s", (_, trail) => {
    const stops = trail.stops.map((s, i) => byId.get(s.at) ?? { lat: 28.5834 + i * 0.0004, lng: 77.2333 });
    const points = sketchRoute(stops, box);
    for (const p of points) {
      expect(p.x).toBeGreaterThanOrEqual(box.padding - 1);
      expect(p.x).toBeLessThanOrEqual(box.width - box.padding + 1);
      expect(p.y).toBeGreaterThanOrEqual(box.padding - 1);
      expect(p.y).toBeLessThanOrEqual(box.height - box.padding + 1);
    }
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const gap = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y);
        expect(gap, `stations ${i + 1} and ${j + 1}`).toBeGreaterThan(18);
      }
    }
  });
});
