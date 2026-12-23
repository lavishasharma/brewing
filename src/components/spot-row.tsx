import { BadgeCheck } from "lucide-react";
import Link from "next/link";
import type { Spot } from "@/lib/queries/spots";
import { describeSpot } from "@/lib/spot-text";
import { CategoryMark } from "./category-mark";

export function SpotRow({ spot, detail, end }: { spot: Spot; detail?: string; end?: string }) {
  return (
    <li>
      <Link
        href={`/spots/${spot.id}`}
        className="group flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-rule/40"
      >
        <CategoryMark category={spot.category} kind={spot.kind} size={34} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="truncate group-hover:underline">{spot.name}</span>
            {spot.isClaimed && (
              <BadgeCheck aria-label="Official listing" size={16} className="shrink-0 text-good" />
            )}
          </span>
          <span className="block truncate text-sm text-soft">{detail ?? describeSpot(spot)}</span>
        </span>
        {end && <span className="shrink-0 text-sm text-soft tabular-nums">{end}</span>}
      </Link>
    </li>
  );
}
