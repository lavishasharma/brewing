import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EventCard } from "@/components/event-card";
import { PageTitle } from "@/components/field";
import { type EventStatus, listEvents } from "@/lib/queries/events";
import { readPublic } from "@/lib/read";
import { todayInCity } from "@/lib/time";

export const metadata: Metadata = {
  title: "Food festivals and markets",
  description: "What is on in New Delhi, stall by stall.",
};

export default function EventsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <div className="mb-10 flex flex-wrap items-start justify-between gap-x-4 sm:mb-0">
        <PageTitle title="Festivals and markets">
          <p>
            While an event is on, its stalls turn up in search next to the cafés and pubs around it,
            so one trail can hold both.
          </p>
        </PageTitle>
        <Link href="/events/new" className="btn btn-line">
          <Plus aria-hidden size={18} />
          Add an event
        </Link>
      </div>
      <Suspense fallback={<div aria-hidden className="h-64 rounded-xl bg-rule/50" />}>
        <Events />
      </Suspense>
    </div>
  );
}

const SECTIONS: [EventStatus, string][] = [
  ["live", "On now"],
  ["upcoming", "Coming up"],
  ["ended", "Over"],
];

async function Events() {
  const events = await readPublic((q) => listEvents(q, todayInCity()));
  if (events.length === 0) {
    return <p className="text-soft">Nothing listed yet. Know of one? Add it.</p>;
  }
  return SECTIONS.map(([status, heading]) => {
    const group = events.filter((event) => event.status === status);
    if (group.length === 0) return null;
    return (
      <section key={status} className="mb-10">
        <h2 className="mb-3 text-2xl font-bold tracking-tight">{heading}</h2>
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {group.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </ul>
      </section>
    );
  });
}
