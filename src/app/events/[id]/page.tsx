import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RouteMap } from "@/components/route-map";
import { SpotRow } from "@/components/spot-row";
import { EventStatusTag, SampleTag } from "@/components/tags";
import { TrailCard, TrailGrid } from "@/components/trail-card";
import { CATEGORY_INFO, type Category } from "@/lib/categories";
import { walkingMinutes } from "@/lib/geo";
import { isUuid } from "@/lib/ids";
import { getEvent, listStalls } from "@/lib/queries/events";
import { nearbySpots } from "@/lib/queries/spots";
import { listTrails } from "@/lib/queries/trails";
import { readPublic } from "@/lib/read";
import { formatClock, formatDateRange, todayInCity } from "@/lib/time";

type Props = PageProps<"/events/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const event = isUuid(id) ? await readPublic((q) => getEvent(q, id, todayInCity())) : null;
  if (!event) return { title: "Event" };
  return {
    title: event.name,
    description: `${event.stallCount} stalls at ${event.venue}, ${formatDateRange(event.startsOn, event.endsOn)}.`,
    robots: event.isSample ? { index: false } : undefined,
  };
}

/** What people look for around an event, in the order they usually want it. */
const AROUND: { heading: string; category: Category }[] = [
  { heading: "Coffee first", category: "cafe" },
  { heading: "Sit down for a meal", category: "restaurant" },
  { heading: "A drink after", category: "bar" },
];

export default async function EventPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const data = await readPublic(async (q) => {
    const event = await getEvent(q, id, todayInCity());
    if (!event) return null;
    const around = [];
    for (const { heading, category } of AROUND) {
      around.push({
        heading,
        spots: await nearbySpots(q, {
          near: event,
          radiusM: 1800,
          date: event.startsOn,
          categories: [category],
          placesOnly: true,
          limit: 4,
        }),
      });
    }
    return {
      event,
      around: around.filter((group) => group.spots.length > 0),
      stalls: await listStalls(q, id),
      trails: await listTrails(q, { eventId: id, limit: 6 }),
    };
  });
  if (!data) notFound();
  const { event, around, stalls, trails } = data;
  const isOver = event.status === "ended";

  return (
    <article className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="flex flex-wrap items-center gap-2">
            <EventStatusTag status={event.status} />
            {!event.isVerified && <span className="text-sm text-soft">Added by a visitor</span>}
            {event.isSample && <SampleTag />}
          </p>
          <h1 className="mt-3 text-4xl leading-[0.98] font-extrabold tracking-tight sm:text-6xl">
            {event.name}
          </h1>
          <p className="mt-4 text-lg text-soft">
            {event.venue}, {formatDateRange(event.startsOn, event.endsOn)},{" "}
            {formatClock(event.opensAt)} to {formatClock(event.closesAt)}
          </p>
        </div>
        {!isOver && (
          <Link href="/trails/new" className="btn btn-ribbon">
            Log a day here
          </Link>
        )}
      </header>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-12">
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold tracking-tight">
              {stalls.length} {stalls.length === 1 ? "stall" : "stalls"}
            </h2>
            {!isOver && (
              <Link href={`/spots/new?event=${event.id}`} className="btn btn-line">
                <Plus aria-hidden size={18} />
                Add a stall
              </Link>
            )}
          </div>
          {stalls.length === 0 ? (
            <p className="mt-3 text-soft">Nobody has listed a stall yet.</p>
          ) : (
            <ul className="mt-3 -mx-2 grid grid-cols-1 sm:grid-cols-2">
              {stalls.map((stall) => (
                <SpotRow
                  key={stall.id}
                  spot={stall}
                  detail={[
                    stall.stallLabel && `Stall ${stall.stallLabel}`,
                    stall.cuisine.join(", ") || CATEGORY_INFO[stall.category].label,
                    stall.veg === "only" && "veg only",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  end={stall.logCount > 0 ? `${stall.logCount} ${stall.logCount === 1 ? "log" : "logs"}` : undefined}
                />
              ))}
            </ul>
          )}
        </section>
        <RouteMap
          title={`Map around ${event.name}`}
          className="h-80"
          points={[
            { lat: event.lat, lng: event.lng, category: "quick_bite", kind: "kiosk", label: event.name, text: "★" },
            ...around.flatMap((group) =>
              group.spots.map((s) => ({
                lat: s.lat,
                lng: s.lng,
                category: s.category,
                kind: s.kind,
                label: s.name,
                href: `/spots/${s.id}`,
              })),
            ),
          ]}
        />
      </div>

      {around.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-bold tracking-tight">Before and after, on foot</h2>
          <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-3">
            {around.map((group) => (
              <div key={group.heading}>
                <h3 className="font-sans font-semibold text-soft">{group.heading}</h3>
                <ul className="mt-1 -mx-2">
                  {group.spots.map((s) => (
                    <SpotRow
                      key={s.id}
                      spot={s}
                      detail={s.cuisine.join(", ") || (s.areaName ?? undefined)}
                      end={`${walkingMinutes(event, s)} min`}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-14">
        <h2 className="text-2xl font-bold tracking-tight">Trails through this event</h2>
        {trails.length > 0 ? (
          <div className="mt-4">
            <TrailGrid>
              {trails.map((trail) => (
                <TrailCard key={trail.id} trail={trail} />
              ))}
            </TrailGrid>
          </div>
        ) : (
          <p className="mt-2 text-soft">No one has shared a trail from here yet.</p>
        )}
      </section>
    </article>
  );
}
