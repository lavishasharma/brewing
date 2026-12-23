/**
 * Draws a trail the way a metro map would: keep the order and rough direction
 * of travel, snap every leg to 45 degrees and squash the distances. Two stalls
 * 40 m apart and a pub 3 km away both stay readable.
 */
import { distanceMeters, type LatLng } from "./geo";

export type Point = { x: number; y: number };

const DIRECTIONS: Point[] = Array.from({ length: 8 }, (_, i) => ({
  x: Math.cos((i * Math.PI) / 4),
  y: -Math.sin((i * Math.PI) / 4), // screen y points down, so north is negative
}));

/** 1 for next door, up to 2.6 for a long walk. */
const legLength = (meters: number) => Math.min(2.6, 1 + Math.log2(1 + meters / 400) / 2);

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Distance from p to the line between a and b. */
function gapToLeg(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return gap(p, { x: a.x + t * dx, y: a.y + t * dy });
}

function layOut(stops: LatLng[]): Point[] {
  const points: Point[] = [{ x: 0, y: 0 }];
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1], stops[i]];
    const east = (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180);
    const north = b.lat - a.lat;
    const heading = Math.round(Math.atan2(north, east) / (Math.PI / 4));
    const length = legLength(distanceMeters(a, b));
    const from = points[i - 1];

    // Turn away in 45 degree steps until the new station has room.
    let best = from;
    let bestRoom = -1;
    for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const d = DIRECTIONS[(((heading + turn) % 8) + 8) % 8];
      const to = { x: from.x + d.x * length, y: from.y + d.y * length };
      let room = Infinity;
      for (let j = 0; j < i - 1; j++) {
        room = Math.min(room, gapToLeg(to, points[j], points[j + 1]), gapToLeg(points[j], from, to));
      }
      if (room > bestRoom) [best, bestRoom] = [to, room];
      if (room >= 0.75) break;
    }
    points.push(best);
  }
  return points;
}

/** Places the stops inside a width x height box, `padding` away from the edges. */
export function sketchRoute(
  stops: LatLng[],
  box: { width: number; height: number; padding: number },
): Point[] {
  if (stops.length === 0) return [];
  let points = layOut(stops);

  const size = (axis: "x" | "y") =>
    Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis]));
  // A tall route in a wide box is easier to read lying down.
  if (box.width > box.height && size("y") > size("x") * 1.4) {
    points = points.map((p) => ({ x: -p.y, y: p.x }));
  }

  const [w, h] = [size("x"), size("y")];
  const [minX, minY] = [Math.min(...points.map((p) => p.x)), Math.min(...points.map((p) => p.y))];
  const scale = Math.min(
    (box.width - 2 * box.padding) / Math.max(w, 0.001),
    (box.height - 2 * box.padding) / Math.max(h, 0.001),
    box.width / 5, // keeps a two-stop trail from stretching edge to edge
  );
  const round = (n: number) => Math.round(n * 10) / 10;
  return points.map((p) => ({
    x: round(box.width / 2 + (p.x - minX - w / 2) * scale),
    y: round(box.height / 2 + (p.y - minY - h / 2) * scale),
  }));
}
