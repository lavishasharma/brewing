import { describe, expect, it } from "vitest";
import { mosaic } from "@/lib/glass";

const box = { width: 320, height: 150 };
const stops = [
  { x: 60, y: 40, category: "cafe" },
  { x: 160, y: 40, category: "bar" },
  { x: 160, y: 110, category: "dessert" },
] as const;

/** Every pane as a list of corners. */
const panes = (paths: { d: string }[]) =>
  paths.flatMap(({ d }) =>
    d
      .split("Z")
      .filter(Boolean)
      .map((pane) => pane.slice(1).split("L").map((corner) => corner.split(" ").map(Number))),
  );

const area = (pane: number[][]) =>
  Math.abs(
    pane.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = pane[(i + 1) % pane.length];
      return sum + x * nextY - nextX * y;
    }, 0),
  ) / 2;

describe("mosaic", () => {
  it("draws the same window for the same trail", () => {
    expect(mosaic([...stops], box, 32)).toEqual(mosaic([...stops], box, 32));
  });

  it("gives every kind of stop its own colour", () => {
    const tints = mosaic([...stops], box, 32).map((path) => path.tint);
    expect(tints).toEqual(expect.arrayContaining(["cafe", "bar", "dessert"]));
    expect(tints).not.toContain("restaurant");
  });

  it.each([[[]], [[...stops]], [[stops[0]]]])("fills the box without gaps or overlaps", (trail) => {
    const all = panes(mosaic(trail, box, 32));
    const covered = all.reduce((sum, pane) => sum + area(pane), 0);
    expect(Math.abs(covered / (box.width * box.height) - 1)).toBeLessThan(0.02);
    for (const [x, y] of all.flat()) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(box.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(box.height);
    }
  });
});
