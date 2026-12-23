import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddSpotForm } from "@/components/add-spot-form";
import { PageTitle } from "@/components/field";
import { isUuid } from "@/lib/ids";
import { getEvent } from "@/lib/queries/events";
import { listAreas } from "@/lib/queries/spots";
import { getTrail } from "@/lib/queries/trails";
import { readAsViewer } from "@/lib/read";
import { todayInCity } from "@/lib/time";

export const metadata: Metadata = { title: "Add a place" };

export default function NewSpotPage({ searchParams }: PageProps<"/spots/new">) {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-10 sm:px-6">
      <Suspense fallback={<div className="h-screen" />}>
        <NewSpot searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewSpot({ searchParams }: Pick<PageProps<"/spots/new">, "searchParams">) {
  const { event: eventId, trail: trailId } = await searchParams;
  if (eventId !== undefined && !isUuid(eventId)) notFound();

  const { event, trail, areas } = await readAsViewer(async (q, viewer) => ({
    event: eventId ? await getEvent(q, eventId, todayInCity()) : null,
    trail: isUuid(trailId) ? await getTrail(q, trailId, viewer?.id ?? null) : null,
    areas: await listAreas(q),
  }));
  if (eventId && !event) notFound();

  // Start the map where the visitor most likely is: their last stop.
  const start =
    trail?.stops.at(-1)?.spot ??
    areas.find((a) => a.id === trail?.areaId) ??
    areas.find((a) => a.id === "connaught-place") ??
    areas[0];

  return (
    <>
      <PageTitle title={event ? "Add a stall" : "Add a place"}>
        <p>
          {event
            ? `At ${event.name}, ${event.venue}. It shows up in search while the event is on.`
            : "For a café, restaurant or pub that search does not find. Everyone can use it once it is added."}
        </p>
      </PageTitle>
      <AddSpotForm
        event={event ? { id: event.id, name: event.name } : undefined}
        trailId={trail?.isMine ? trail.id : undefined}
        start={{ lat: start.lat, lng: start.lng }}
      />
    </>
  );
}
