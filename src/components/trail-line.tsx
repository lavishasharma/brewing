import { Car, Footprints } from "lucide-react";
import Link from "next/link";
import type { Category } from "@/lib/categories";
import { formatDistance, type LatLng, walkingMeters, walkingMinutes } from "@/lib/geo";
import { formatClock } from "@/lib/time";
import { CategoryMark } from "./category-mark";

export type LineStop = LatLng & {
  key: string;
  name: string;
  href: string;
  category: Category;
  kind: "place" | "kiosk";
  /** "HH:MM" */
  time: string | null;
  /** One line under the name. */
  detail: string;
  mapsUrl: string | null;
  tag?: React.ReactNode;
  body?: React.ReactNode;
};

/** Beyond this most people would rather ride. */
const WALKABLE_MIN = 35;

/** A day out as one gilt line: a roundel per stop, with the walk in between. Goes inside TrailLights. */
export function TrailLine({
  stops,
  heading: Heading = "h3",
}: {
  stops: LineStop[];
  /** The level that follows the heading above the line. */
  heading?: "h2" | "h3";
}) {
  return (
    <ol>
      {stops.map((stop, i) => {
        const next = stops[i + 1];
        return (
          <li
            key={stop.key}
            id={`stop-${i + 1}`}
            style={{ "--step": i } as React.CSSProperties}
            className="relative grid scroll-mt-6 grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4"
          >
            {next && (
              <span
                aria-hidden
                data-light
                className="absolute top-5 -bottom-5 left-0 flex w-10 justify-center"
              >
                <span className="w-2 border-x-[1.5px] border-lead bg-rule">
                  <span className="light-leg block size-full origin-top bg-gilt [--from-y:0]" />
                </span>
              </span>
            )}
            <span
              data-light
              className={`relative h-fit bg-paper p-0.5 ${stop.kind === "place" ? "rounded-full" : "rounded-xl"}`}
            >
              <span className="light-mark flex">
                <CategoryMark category={stop.category} kind={stop.kind} />
              </span>
            </span>
            <div className={next ? "pb-9" : ""}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                {stop.time && (
                  <span className="font-semibold tabular-nums">{formatClock(stop.time)}</span>
                )}
                <Heading className="text-xl leading-tight font-bold tracking-tight">
                  <Link href={stop.href} className="underline-offset-4 hover:underline">
                    {stop.name}
                  </Link>
                </Heading>
                {stop.tag}
              </div>
              <p className="text-sm text-soft">
                {stop.detail}
                {stop.mapsUrl && (
                  <>
                    {"\u00a0· "}
                    <a
                      href={stop.mapsUrl}
                      rel="noreferrer"
                      className="whitespace-nowrap underline underline-offset-4 hover:text-ink"
                    >
                      <span className="sr-only">{stop.name} in </span>
                      Google Maps
                    </a>
                  </>
                )}
              </p>
              {stop.body}
              {next && <Leg from={stop} to={next} />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Leg({ from, to }: { from: LatLng; to: LatLng }) {
  const minutes = walkingMinutes(from, to);
  const distance = formatDistance(walkingMeters(from, to));
  const walkable = minutes <= WALKABLE_MIN;
  const Icon = walkable ? Footprints : Car;
  return (
    <p className="mt-4 flex items-center gap-1.5 text-sm text-soft">
      <Icon aria-hidden size={15} />
      {walkable ? `${minutes} min walk, ${distance}` : `${distance} away, take an auto or the metro`}
    </p>
  );
}
