import Link from "next/link";
import type { EventCard as Event } from "@/lib/queries/events";
import { formatClock, formatDateRange } from "@/lib/time";
import { EventStatusTag, SampleTag } from "./tags";

export function EventCard({ event }: { event: Event }) {
  return (
    <li
      className={`relative flex flex-col gap-2 rounded-xl border bg-card p-5 hover:border-soft ${
        event.status === "live" ? "border-signal" : "border-rule"
      }`}
    >
      <p className="flex flex-wrap items-center gap-2">
        <EventStatusTag status={event.status} />
        {!event.isVerified && <span className="text-xs text-soft">Added by a visitor</span>}
        {event.isSample && <SampleTag />}
      </p>
      <h3 className="text-2xl leading-tight font-bold tracking-tight">
        <Link href={`/events/${event.id}`} className="after:absolute after:inset-0 after:rounded-xl">
          {event.name}
        </Link>
      </h3>
      <p className="text-soft">{event.venue}</p>
      <p className="mt-auto pt-2 font-medium tabular-nums">
        {formatDateRange(event.startsOn, event.endsOn)}, {formatClock(event.opensAt)} to{" "}
        {formatClock(event.closesAt)}
        <span className="block font-normal text-soft">
          {event.stallCount === 0
            ? "No stalls listed yet"
            : `${event.stallCount} ${event.stallCount === 1 ? "stall" : "stalls"}`}
        </span>
      </p>
    </li>
  );
}
