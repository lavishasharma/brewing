import { Bookmark, GitFork, Tent } from "lucide-react";
import Link from "next/link";
import { formatDistance, routeMeters } from "@/lib/geo";
import type { TrailCard as Trail } from "@/lib/queries/trails";
import { rupees } from "@/lib/spot-text";
import { RouteSketch } from "./route-sketch";
import { SampleTag, VisibilityTag } from "./tags";

export function TrailCard({ trail, showVisibility }: { trail: Trail; showVisibility?: boolean }) {
  const facts = [
    `${trail.stops.length} ${trail.stops.length === 1 ? "stop" : "stops"}`,
    trail.stops.length > 1 && formatDistance(routeMeters(trail.stops)),
    trail.totalSpend && rupees(trail.totalSpend),
  ].filter(Boolean);

  return (
    <li className="group relative flex flex-col overflow-hidden rounded-xl border-[1.5px] border-lead bg-card transition-shadow duration-150 hover:shadow-[0_0_0_3px_var(--gilt)] dark:border-rule">
      <div className="border-b-[1.5px] border-lead">
        {trail.stops.length > 0 ? (
          <RouteSketch stops={trail.stops} className="block w-full" />
        ) : (
          <p className="cloth flex aspect-[32/15] items-center justify-center text-sm">
            No stops yet
          </p>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-xl leading-tight font-bold tracking-tight">
          <Link href={`/trails/${trail.id}`} className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-3 focus-visible:after:outline-gilt">
            {trail.title}
          </Link>
        </h3>
        <p className="flex items-center justify-between gap-2 text-sm text-soft">
          {[trail.authorName, trail.areaName].filter(Boolean).join(" in ")}
          {showVisibility && <VisibilityTag visibility={trail.visibility} />}
          {trail.isSample && <SampleTag />}
        </p>
        {trail.summary && <p className="line-clamp-2 text-[0.95rem]">{trail.summary}</p>}
        {trail.eventNames.map((name) => (
          <p key={name} className="flex items-center gap-1.5 text-sm font-medium">
            <Tent aria-hidden size={16} className="shrink-0" />
            {name}
          </p>
        ))}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-sm text-soft">
          <span className="tabular-nums">{facts.join(" · ")}</span>
          {trail.saveCount > 0 && (
            <span className="flex items-center gap-1 tabular-nums">
              <Bookmark aria-hidden size={14} />
              {trail.saveCount}
              <span className="sr-only">{trail.saveCount === 1 ? "save" : "saves"}</span>
            </span>
          )}
          {trail.forkCount > 0 && (
            <span className="flex items-center gap-1 tabular-nums">
              <GitFork aria-hidden size={14} />
              {trail.forkCount}
              <span className="sr-only">{trail.forkCount === 1 ? "copy" : "copies"}</span>
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

export function TrailGrid({ children }: { children: React.ReactNode }) {
  return <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{children}</ul>;
}

export function TrailGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-rule bg-card">
          <div className="cloth aspect-[32/15]" />
          <div className="space-y-3 p-4">
            <div className="h-5 w-3/4 rounded bg-rule" />
            <div className="h-4 w-1/2 rounded bg-rule" />
            <div className="h-4 w-full rounded bg-rule" />
          </div>
        </div>
      ))}
    </div>
  );
}
