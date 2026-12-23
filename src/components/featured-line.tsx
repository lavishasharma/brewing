import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { TrailCard } from "@/lib/queries/trails";
import { CategoryMark } from "./category-mark";

/** One trail across the hero: sideways on wide screens, downwards on phones. */
export function FeaturedLine({ trail }: { trail: TrailCard }) {
  const count = trail.stops.length;
  return (
    <div className="mt-12 sm:mt-16">
      <ol className="flex flex-col md:flex-row">
        {trail.stops.map((stop, i) => (
          <li
            key={i}
            className="relative flex items-center gap-4 pb-5 last:pb-0 md:block md:flex-1 md:pb-0"
          >
            {i < count - 1 && (
              <span
                aria-hidden
                className="absolute top-5 left-5 h-full w-2 origin-top -translate-x-1/2 animate-[draw-line_260ms_ease-out_both] bg-signal [--from-y:0] md:top-5 md:h-2 md:w-full md:origin-left md:translate-x-0 md:-translate-y-1/2 md:[--from-x:0] md:[--from-y:1]"
                style={{ animationDelay: `${200 + i * 200}ms` }}
              />
            )}
            <span
              className="relative inline-flex animate-[arrive_220ms_ease-out_both] rounded-full bg-board p-0.5"
              style={{
                animationDelay: `${120 + i * 200}ms`,
                borderRadius: stop.kind === "kiosk" ? "0.75rem" : undefined,
              }}
            >
              <CategoryMark category={stop.category} kind={stop.kind} />
            </span>
            <span className="leading-tight font-medium md:mt-3 md:block md:pr-4">{stop.name}</span>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-board-rule pt-4">
        <Link
          href={`/trails/${trail.id}`}
          className="group inline-flex items-center gap-2 font-semibold underline-offset-4 hover:underline"
        >
          {trail.title}
          <ArrowRight aria-hidden size={18} />
        </Link>
        <p className="flex items-center gap-4 text-sm text-board-soft">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-full border-2 border-board-soft" />
            Place
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-[3px] border-2 border-board-soft" />
            Festival stall
          </span>
        </p>
      </div>
    </div>
  );
}

export function FeaturedLineSkeleton() {
  return <div aria-hidden className="mt-12 h-88 sm:mt-16 md:h-36" />;
}
