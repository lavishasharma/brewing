import type { Category } from "@/lib/categories";
import { mosaic, petals, star, type Tint } from "@/lib/glass";
import { sketchRoute } from "@/lib/sketch";

type SketchStop = { category: Category; kind: "place" | "kiosk"; lat: number; lng: number };

export type GlassPalette = {
  lead: string;
  gilt: string;
  /** Behind the roses. */
  milk: string;
  glass: Record<Tint, string>;
  solid: Record<Category, string>;
};

/** The colours of the page, so windows follow light and dark mode. */
export const PAGE_GLASS: GlassPalette = {
  lead: "var(--lead)",
  gilt: "var(--gilt)",
  milk: "var(--glass-milk)",
  glass: {
    cafe: "var(--glass-cafe)",
    restaurant: "var(--glass-restaurant)",
    quick_bite: "var(--glass-quick-bite)",
    dessert: "var(--glass-dessert)",
    bar: "var(--glass-bar)",
    clear: "var(--glass-clear)",
    leaf: "var(--glass-leaf)",
    butter: "var(--glass-butter)",
    sky: "var(--glass-sky)",
  },
  solid: {
    cafe: "var(--cafe)",
    restaurant: "var(--restaurant)",
    quick_bite: "var(--quick-bite)",
    dessert: "var(--dessert)",
    bar: "var(--bar)",
  },
};

/**
 * A trail as a leaded window: panes tinted by what is eaten nearby, the route in
 * gilt, a rose for a place and a star for a stall. Plain SVG without components
 * of its own, because the share image is drawn by a renderer that needs that.
 */
export function drawWindow(
  stops: SketchStop[],
  { scale, ...box }: { width: number; height: number; padding: number; scale: number },
  colors: GlassPalette,
) {
  const points = sketchRoute(stops, box).map((p, i) => ({ ...p, ...stops[i] }));
  const line = points.map((p) => `${p.x},${p.y}`).join(" ");
  const edge = 5 * scale;
  const border = {
    x: edge / 2,
    y: edge / 2,
    width: box.width - edge,
    height: box.height - edge,
    fill: "none",
    strokeWidth: edge,
    strokeLinejoin: "miter" as const,
  };
  const lead = { stroke: colors.lead, strokeWidth: 1.5 * scale };
  const corners = [
    { x: edge, y: edge },
    { x: box.width - edge, y: edge },
    { x: edge, y: box.height - edge },
    { x: box.width - edge, y: box.height - edge },
  ];
  return (
    <g strokeLinejoin="round">
      {mosaic(points, box, 32 * scale).map(({ tint, d }) => (
        <path key={tint} d={d} fill={colors.glass[tint]} {...lead} />
      ))}
      {/* A quarter of a rose in every corner. The border covers the rest of it. */}
      {corners.map((corner, i) => (
        <circle key={i} cx={corner.x} cy={corner.y} r={27 * scale} fill={colors.glass.butter} {...lead} />
      ))}
      <path
        d={corners.map((corner) => petals(corner, 8 * scale, 25.5 * scale, 16)).join("")}
        fill={colors.glass[points[0]?.category ?? "leaf"]}
        stroke={colors.lead}
        strokeWidth={scale}
      />
      <path
        d={corners.map((corner) => petals(corner, 8 * scale, 17 * scale, 16, 0.7)).join("")}
        fill={colors.milk}
        stroke={colors.lead}
        strokeWidth={0.8 * scale}
      />
      <rect {...border} stroke={colors.glass.leaf} />
      <rect {...border} stroke={colors.glass.butter} strokeDasharray={`${12 * scale} ${12 * scale}`} />
      <rect {...border} stroke={colors.lead} strokeDasharray={`${1.2 * scale} ${10.8 * scale}`} />
      <rect
        x={edge}
        y={edge}
        width={box.width - 2 * edge}
        height={box.height - 2 * edge}
        fill="none"
        {...lead}
      />
      <polyline points={line} fill="none" stroke={colors.lead} strokeWidth={8 * scale} strokeLinecap="round" />
      <polyline points={line} fill="none" stroke={colors.gilt} strokeWidth={5 * scale} strokeLinecap="round" />
      {points.map((p, i) => {
        const solid = colors.solid[p.category];
        // On a trail card, pointing at it sends a light along the stops.
        const light = {
          className: "group-focus-within:light-stop group-hover:light-stop",
          style: { "--step": i } as React.CSSProperties,
        };
        const wheel = {
          className: "group-focus-within:light-wheel group-hover:light-wheel",
          style: { transformOrigin: `${p.x}px ${p.y}px` },
        };
        return p.kind === "place" ? (
          <g key={i} {...light}>
            <circle cx={p.x} cy={p.y} r={10 * scale} fill={colors.milk} {...lead} />
            <path d={petals(p, 2.5 * scale, 9 * scale, 8, 0.9)} fill={solid} {...wheel} />
            <circle cx={p.x} cy={p.y} r={2.6 * scale} fill={colors.gilt} />
          </g>
        ) : (
          <g key={i} {...light}>
            <g {...wheel}>
              <path d={star(p, 11.5 * scale)} fill={colors.milk} {...lead} />
              <path d={star(p, 8 * scale)} fill={solid} />
            </g>
            <circle cx={p.x} cy={p.y} r={2.6 * scale} fill={colors.gilt} />
          </g>
        );
      })}
    </g>
  );
}

const BOX = { width: 320, height: 150, padding: 26, scale: 1 };

/** Decorative: the text beside it carries the same facts. */
export function RouteSketch({ stops, className }: { stops: SketchStop[]; className?: string }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${BOX.width} ${BOX.height}`} className={className}>
      {drawWindow(stops, BOX, PAGE_GLASS)}
    </svg>
  );
}
