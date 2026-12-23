import type { Category } from "@/lib/categories";
import { sketchRoute } from "@/lib/sketch";
import { CATEGORY_COLOR } from "./category-mark";

type SketchStop = { category: Category; kind: "place" | "kiosk"; lat: number; lng: number };

/** A trail as a small metro map. Decorative: the text beside it carries the same facts. */
export function RouteSketch({ stops, className }: { stops: SketchStop[]; className?: string }) {
  const box = { width: 320, height: 150, padding: 24 };
  const points = sketchRoute(stops, box);
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${box.width} ${box.height}`}
      className={className}
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <polyline
        points={points.map((p) => `${p.x},${p.y}`).join(" ")}
        stroke="var(--signal)"
        strokeWidth={7}
      />
      {points.map((p, i) => {
        const shared = {
          fill: "var(--on-board)",
          stroke: CATEGORY_COLOR[stops[i].category],
          strokeWidth: 4.5,
        };
        return stops[i].kind === "place" ? (
          <circle key={i} cx={p.x} cy={p.y} r={8} {...shared} />
        ) : (
          <rect key={i} x={p.x - 7.5} y={p.y - 7.5} width={15} height={15} rx={2.5} {...shared} />
        );
      })}
    </svg>
  );
}
