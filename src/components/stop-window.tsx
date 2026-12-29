import { useId } from "react";
import type { Category } from "@/lib/categories";
import { onCircle, petals, type Tint } from "@/lib/glass";
import { CATEGORY_ICON } from "./category-mark";
import { PAGE_GLASS } from "./route-sketch";

const { lead, gilt, milk, glass, solid } = PAGE_GLASS;

/** Every kind of stop has a rose of its own, and a second colour to set it off. */
const ROSE: Record<Category, { petals: number; beside: Tint }> = {
  cafe: { petals: 8, beside: "butter" },
  restaurant: { petals: 12, beside: "leaf" },
  quick_bite: { petals: 10, beside: "cafe" },
  dessert: { petals: 7, beside: "sky" },
  bar: { petals: 16, beside: "dessert" },
};

const W = 120;
const H = 178;
const ROSE_AT = { x: W / 2, y: 90 };
/** The width of one of the six flaps over a stall. */
const AWNING = (W - 2) / 6;

/** The opening of the window, `inset` from its edge: an ogee arch, or square for a stall. */
function opening(kind: "place" | "kiosk", inset: number): string {
  const [left, right, bottom] = [2 + inset, W - 2 - inset, H - 2 - inset];
  if (kind === "kiosk") return `M${left} ${bottom}V${18 + inset}H${right}V${bottom}Z`;
  const spring = 64;
  const tip = 2 + inset * 1.7;
  return (
    `M${left} ${bottom}V${spring}` +
    `C${left} ${28 + inset * 0.6} ${W / 2 - 9} ${28 + inset * 0.9} ${W / 2} ${tip}` +
    `C${W / 2 + 9} ${28 + inset * 0.9} ${right} ${28 + inset * 0.6} ${right} ${spring}V${bottom}Z`
  );
}

/** One stop as a stained-glass window. Decorative: its name is always written next to it. */
export function StopWindow({
  category,
  kind,
  className,
}: {
  category: Category;
  kind: "place" | "kiosk";
  className?: string;
}) {
  const id = useId();
  const Icon = CATEGORY_ICON[category];
  const rose = ROSE[category];
  const main = glass[category];
  const beside = glass[rose.beside];
  const thin = { stroke: lead, strokeWidth: 1.2 };

  const layer = { viewBox: `0 0 ${W} ${H}`, strokeLinejoin: "round" as const };

  // Three drawings on top of each other, so the petals can spin without the rest being drawn again.
  return (
    <span aria-hidden className={`relative block aspect-[120/178] ${className ?? ""}`}>
      <svg {...layer} className="size-full">
        <defs>
          <clipPath id={`${id}-in`}>
            <path d={opening(kind, 9)} />
          </clipPath>
          <pattern id={`${id}-quarries`} width="16" height="22" patternUnits="userSpaceOnUse" x="4" y="2">
            <rect width="16" height="22" fill={glass.clear} />
            <path d="M8 0L16 11L8 22L0 11Z" fill={beside} fillOpacity="0.55" {...thin} strokeWidth="0.9" />
          </pattern>
        </defs>

        {/* The border: panes in turn, cut by thin lead. */}
        <path d={opening(kind, 0)} fill={glass.leaf} />
        <path d={opening(kind, 4.5)} fill="none" stroke={main} strokeWidth="9" strokeDasharray="11 11" />
        <path d={opening(kind, 4.5)} fill="none" stroke={lead} strokeWidth="9" strokeDasharray="1.2 9.8" />
        {[2, W - 11].map((x) => (
          <rect key={x} x={x} y={H - 11} width="9" height="9" fill={glass.butter} {...thin} />
        ))}

        <path d={opening(kind, 9)} fill={`url(#${id}-quarries)`} />
        <g clipPath={`url(#${id}-in)`}>
          {/* A row of small arches at the foot. */}
          {[0, 1, 2].map((i) => {
            const x = 11 + i * 32.7;
            return (
              <path
                key={i}
                d={`M${x} 170V148Q${x + 4} 140 ${x + 16.3} 134Q${x + 28.7} 140 ${x + 32.7} 148V170Z`}
                fill={i === 1 ? main : glass.butter}
                {...thin}
              />
            );
          })}

          <circle cx={ROSE_AT.x} cy={ROSE_AT.y} r="42" fill={beside} stroke={lead} strokeWidth="2" />

          {kind === "place" && (
            <g>
              <circle cx={W / 2} cy="36" r="8.5" fill={milk} {...thin} />
              <path d={petals({ x: W / 2, y: 36 }, 0, 8, 4)} fill={solid[category]} />
            </g>
          )}
        </g>

        <path d={opening(kind, 9)} fill="none" stroke={lead} strokeWidth="2" />
        <path d={opening(kind, 0)} fill="none" stroke={lead} strokeWidth="3" />

        {kind === "kiosk" &&
          Array.from({ length: 6 }, (_, i) => (
            <path
              key={i}
              d={`M${1 + i * AWNING} 4h${AWNING}V26a${AWNING / 2} ${AWNING / 2} 0 0 1-${AWNING} 0Z`}
              fill={i % 2 ? milk : main}
              stroke={lead}
              strokeWidth="1.6"
            />
          ))}
      </svg>
      <svg
        {...layer}
        className="light-wheel absolute inset-0 size-full"
        style={{ transformOrigin: `${(ROSE_AT.x / W) * 100}% ${(ROSE_AT.y / H) * 100}%` }}
      >
        <path d={petals(ROSE_AT, 15, 40, rose.petals)} fill={main} {...thin} />
        <path d={petals(ROSE_AT, 15, 29, rose.petals, 0.62)} fill={milk} {...thin} strokeWidth="0.9" />
        {Array.from({ length: rose.petals }, (_, i) => {
          const p = onCircle(ROSE_AT, 37.5, (i + 0.5) / rose.petals);
          return <circle key={i} cx={p.x} cy={p.y} r="2.4" fill={gilt} {...thin} strokeWidth="0.8" />;
        })}
      </svg>
      <svg {...layer} className="absolute inset-0 size-full">
        <circle cx={ROSE_AT.x} cy={ROSE_AT.y} r="17" fill={solid[category]} stroke={lead} strokeWidth="2" />
        <circle cx={ROSE_AT.x} cy={ROSE_AT.y} r="14.4" fill="none" stroke={gilt} strokeWidth="0.9" />
        <Icon x={ROSE_AT.x - 9} y={ROSE_AT.y - 9} size={18} color="var(--on-category)" strokeWidth={2.1} />
      </svg>
    </span>
  );
}
