import Link from "next/link";
import type { EventCard as Event } from "@/lib/queries/events";
import { formatClock, formatDateRange } from "@/lib/time";
import { EventStatusTag, SampleTag } from "./tags";

export function EventCard({ event }: { event: Event }) {
  return (
    <li
      className={`relative flex flex-col gap-2 overflow-hidden rounded-xl border-[1.5px] bg-card p-5 pt-9 hover:border-ink ${
        event.status === "live" ? "border-ink" : "border-rule"
      }`}
    >
      <Awning isLive={event.status === "live"} />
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

/** The stall roof over every event. Faded once there is nothing under it to eat yet, or any more. */
function Awning({ isLive }: { isLive: boolean }) {
  return (
    <span
      aria-hidden
      className={`cloth cloth-rose hem absolute inset-x-0 top-0 h-5 [--scallop:0.4375rem] [--weave:0.875rem] ${
        isLive ? "" : "opacity-50"
      }`}
    />
  );
}
