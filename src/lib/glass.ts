/**
 * The geometry of the stained glass: broken panes around a route, and rosettes.
 * It is all worked out from the trail, so a trail always gets the same window.
 */
import type { Category } from "./categories";
import type { Point } from "./sketch";

/** A pane takes the colour of a kind of stop, or one of the plain tints between them. */
export type Tint = Category | "clear" | "leaf" | "butter" | "sky";

const PLAIN: Tint[] = ["clear", "leaf", "clear", "sky", "butter", "leaf"];

/** Repeatable "random" numbers between 0 and 1 (mulberry32). */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The part of a polygon that is closer to `a` than to `b`. */
function keepNearer(polygon: Point[], a: Point, b: Point): Point[] {
  const nx = b.x - a.x;
  const ny = b.y - a.y;
  const middle = (nx * (a.x + b.x) + ny * (a.y + b.y)) / 2;
  const side = (p: Point) => nx * p.x + ny * p.y - middle;
  const kept: Point[] = [];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length];
    const [sp, sq] = [side(p), side(q)];
    if (sp <= 0) kept.push(p);
    if (sp < 0 !== sq < 0 && sp !== sq) {
      const t = sp / (sp - sq);
      kept.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) });
    }
  });
  return kept;
}

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

type Box = { width: number; height: number };

/**
 * Breaks a box into panes about `size` wide, with one pane around every stop.
 * Returns one SVG path per tint, which keeps a page full of windows light.
 */
export function mosaic(
  stops: (Point & { category: Category })[],
  box: Box,
  size: number,
): { tint: Tint; d: string }[] {
  const random = randomFrom(
    stops.reduce((sum, p) => Math.imul(sum, 31) + Math.round(p.x * 7 + p.y * 13), stops.length + 1),
  );
  const frame: Point[] = [
    { x: 0, y: 0 },
    { x: box.width, y: 0 },
    { x: box.width, y: box.height },
    { x: 0, y: box.height },
  ];

  const columns = Math.round(box.width / size);
  const rows = Math.round(box.height / size);
  let loose: Point[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const p = {
        x: ((column + (row % 2 ? 0.75 : 0.25) + (random() - 0.5) * 0.7) * box.width) / columns,
        y: ((row + 0.5 + (random() - 0.5) * 0.7) * box.height) / rows,
      };
      if (stops.every((stop) => gap(p, stop) > size * 0.7)) loose.push(p);
    }
  }

  const cell = (seed: Point, seeds: Point[]) =>
    seeds.reduce((left, other) => (other === seed ? left : keepNearer(left, seed, other)), frame);

  // Pulling every seed to the middle of its pane once gets rid of the slivers.
  const rough = [...stops, ...loose];
  loose = loose.map((seed) => {
    const pane = cell(seed, rough);
    return {
      x: pane.reduce((sum, p) => sum + p.x, 0) / pane.length,
      y: pane.reduce((sum, p) => sum + p.y, 0) / pane.length,
    };
  });

  const seeds: Point[] = [...stops, ...loose];
  const paths = new Map<Tint, string>();
  seeds.forEach((seed, i) => {
    const pane = cell(seed, seeds);
    if (pane.length < 3) return;
    const nearest = stops.length
      ? stops.reduce((best, stop) => (gap(seed, stop) < gap(seed, best) ? stop : best))
      : null;
    const glows = nearest && (i < stops.length || (gap(seed, nearest) < size * 1.9 && random() < 0.7));
    const tint = glows ? nearest.category : PLAIN[Math.floor(random() * PLAIN.length)];
    const d = `M${pane.map((p) => `${Math.round(p.x)} ${Math.round(p.y)}`).join("L")}Z`;
    paths.set(tint, (paths.get(tint) ?? "") + d);
  });
  return [...paths].map(([tint, d]) => ({ tint, d }));
}

const round = (n: number) => Math.round(n * 10) / 10;

/** A point at `radius` and `turn` (0 is up, 1 is once around). */
export function onCircle(center: Point, radius: number, turn: number): Point {
  const angle = (turn - 0.25) * 2 * Math.PI;
  return {
    x: round(center.x + radius * Math.cos(angle)),
    y: round(center.y + radius * Math.sin(angle)),
  };
}

/** `count` lotus petals between two radii, as one path. `fullness` 1 makes neighbours meet. */
export function petals(
  center: Point,
  inner: number,
  outer: number,
  count: number,
  fullness = 1,
): string {
  const at = (radius: number, turn: number) => {
    const p = onCircle(center, radius, turn);
    return `${p.x} ${p.y}`;
  };
  // Round at the belly, then drawn in to a fine tip.
  const belly = inner + (outer - inner) * 0.45;
  const neck = outer - (outer - inner) * 0.24;
  const wide = (fullness * 1.35) / count;
  const slim = (fullness * 0.2) / count;
  return Array.from({ length: count }, (_, i) => {
    const turn = i / count;
    return (
      `M${at(inner, turn)}C${at(belly, turn - wide)} ${at(neck, turn - slim)} ${at(outer, turn)}` +
      `C${at(neck, turn + slim)} ${at(belly, turn + wide)} ${at(inner, turn)}Z`
    );
  }).join("");
}

/** The eight-pointed star of Delhi's stone screens: two squares, one turned. */
export function star(center: Point, radius: number): string {
  const square = (offset: number) =>
    `M${[0, 1, 2, 3]
      .map((i) => {
        const p = onCircle(center, radius, offset + i / 4);
        return `${p.x} ${p.y}`;
      })
      .join("L")}Z`;
  return square(0) + square(1 / 8);
}
