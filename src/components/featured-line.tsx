import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { TrailCard } from "@/lib/queries/trails";
import { StopWindow } from "./stop-window";
import { TrailLights } from "./trail-lights";

/** One trail across the hero, a window for every stop: sideways on wide screens, downwards on phones. */
export function FeaturedLine({ trail }: { trail: TrailCard }) {
  const count = trail.stops.length;
  return (
    <TrailLights className="mt-10 sm:mt-12">
      <ol data-light className="flex flex-col md:flex-row">
        {trail.stops.map((stop, i) => (
          <li
            key={i}
            style={{ "--step": i } as React.CSSProperties}
            className="relative flex items-center gap-5 pb-4 last:pb-0 md:block md:flex-1 md:pb-0 md:last:w-30 md:last:flex-none"
          >
            {i < count - 1 && (
              <span
                aria-hidden
                className="absolute top-12 left-8 h-full w-2.5 -translate-x-1/2 border-x-2 border-lead bg-rule md:top-[5.65rem] md:left-14 md:h-2.5 md:w-full md:translate-x-0 md:-translate-y-1/2 md:border-x-0 md:border-y-2"
              >
                <span className="light-leg block size-full origin-top bg-gilt [--from-y:0] md:origin-left md:[--from-x:0] md:[--from-y:1]" />
              </span>
            )}
            <StopWindow
              category={stop.category}
              kind={stop.kind}
              className="light-stop h-24 shrink-0 md:h-44"
            />
            <span className="leading-tight font-semibold md:mt-3 md:block md:pr-4">{stop.name}</span>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Link
          href={`/trails/${trail.id}`}
          className="group inline-flex items-center gap-2 font-semibold underline-offset-4 hover:underline"
        >
          {trail.title}
          <ArrowRight aria-hidden size={18} />
        </Link>
        <p className="flex items-center gap-4 text-sm">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-4 w-3 rounded-t-full border-2 border-ink bg-card" />
            Place
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-4 w-3 border-2 border-ink bg-card" />
            Festival stall
          </span>
        </p>
      </div>
    </TrailLights>
  );
}

export function FeaturedLineSkeleton() {
  return <div aria-hidden className="mt-10 h-176 sm:mt-12 md:h-73" />;
}
