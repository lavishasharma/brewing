import { Bookmark, GitFork, Pencil, Star } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/form";
import { RouteMap } from "@/components/route-map";
import { ShareButton } from "@/components/share-button";
import { SampleTag, VisibilityTag } from "@/components/tags";
import { TrailLights } from "@/components/trail-lights";
import { TrailLine } from "@/components/trail-line";
import { copyTrail, toggleSave } from "@/lib/actions/trails";
import { formatDistance, routeMeters } from "@/lib/geo";
import { googleMapsUrl } from "@/lib/google-maps";
import { isUuid } from "@/lib/ids";
import { getTrail, type TrailStop } from "@/lib/queries/trails";
import { readAsViewer, readPublic } from "@/lib/read";
import { describeSpot, rupees, shortDate } from "@/lib/spot-text";
import { formatDate, todayInCity } from "@/lib/time";

type Props = PageProps<"/trails/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  // Read as a stranger, so a private title never ends up in a link preview.
  const trail = isUuid(id) ? await readPublic((q) => getTrail(q, id, null)) : null;
  if (!trail) return { title: "Trail", robots: { index: false } };
  return {
    title: trail.title,
    description:
      trail.summary || `${trail.stops.length} food and drink stops in ${trail.areaName ?? "Delhi"}.`,
    robots: trail.visibility === "public" && !trail.isSample ? undefined : { index: false },
  };
}

export default async function TrailPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const trail = await readAsViewer((q, viewer) => getTrail(q, id, viewer?.id ?? null));
  if (!trail) notFound();

  const today = todayInCity();
  const spend = trail.stops.reduce((sum, stop) => sum + (stop.spend ?? 0), 0);
  const facts = [
    `${trail.stops.length} ${trail.stops.length === 1 ? "stop" : "stops"}`,
    trail.stops.length > 1 && formatDistance(routeMeters(trail.stops.map((s) => s.spot))),
    spend > 0 && `${rupees(spend)} per person`,
  ].filter(Boolean);

  return (
    <article className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      <header className="max-w-3xl">
        <h1 className="text-4xl leading-[0.98] font-extrabold tracking-tight sm:text-6xl">
          {trail.title}
        </h1>
        <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-soft">
          <span>
            {trail.isMine ? "Yours" : `By ${trail.authorName}`}
            {trail.areaName && `, ${trail.areaName}`}
            {trail.walkedOn && `, ${formatDate(trail.walkedOn)}`}
          </span>
          {trail.isMine && <VisibilityTag visibility={trail.visibility} />}
          {trail.isSample && <SampleTag />}
        </p>
        {trail.summary && <p className="mt-4 text-lg">{trail.summary}</p>}
        <p className="mt-4 font-medium tabular-nums">{facts.join(" · ")}</p>
        {trail.forkedFrom && (
          <p className="mt-2 text-sm text-soft">
            Copied from{" "}
            <Link
              href={`/trails/${trail.forkedFrom.id}`}
              className="underline underline-offset-4 hover:text-ink"
            >
              {trail.forkedFrom.title}
            </Link>
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {trail.isMine ? (
            <Link href={`/trails/${trail.id}/edit`} className="btn btn-ribbon">
              <Pencil aria-hidden size={18} />
              Edit
            </Link>
          ) : (
            <ActionButton action={copyTrail.bind(null, trail.id)} className="btn btn-ribbon">
              <GitFork aria-hidden size={18} />
              Copy this trail
            </ActionButton>
          )}
          <ActionButton action={toggleSave.bind(null, trail.id)}>
            <Bookmark aria-hidden size={18} fill={trail.savedByMe ? "currentColor" : "none"} />
            {trail.savedByMe ? "Saved" : "Save"}
          </ActionButton>
          {trail.visibility !== "private" && <ShareButton title={trail.title} />}
        </div>
      </header>

      {trail.stops.length === 0 ? (
        <p className="mt-10 cloth rounded-xl border border-dashed border-soft px-6 py-10 text-center">
          No stops yet.
          {trail.isMine && " Edit the trail to add the first one."}
        </p>
      ) : (
        <TrailLights className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-12">
          <div className="lg:order-last">
            <RouteMap
              route
              title="Map of the trail"
              className="h-72 lg:sticky lg:top-6 lg:h-[min(36rem,calc(100dvh-3rem))]"
              points={trail.stops.map(({ spot }, i) => ({
                lat: spot.lat,
                lng: spot.lng,
                category: spot.category,
                kind: spot.kind,
                label: `Stop ${i + 1}: ${spot.name}`,
                text: String(i + 1),
                href: `#stop-${i + 1}`,
              }))}
            />
          </div>
          <TrailLine
            heading="h2"
            stops={trail.stops.map((stop) => ({
              key: stop.id,
              name: stop.spot.name,
              href: `/spots/${stop.spot.id}`,
              category: stop.spot.category,
              kind: stop.spot.kind,
              lat: stop.spot.lat,
              lng: stop.spot.lng,
              time: stop.atTime,
              detail: describeSpot(stop.spot),
              mapsUrl: googleMapsUrl(stop.spot),
              tag: <StallNotice stop={stop} today={today} />,
              body: <Journal stop={stop} />,
            }))}
          />
        </TrailLights>
      )}
    </article>
  );
}

/** Stalls disappear with their event, so say so before someone goes looking. */
function StallNotice({ stop, today }: { stop: TrailStop; today: string }) {
  const { event } = stop.spot;
  if (!event) return null;
  if (event.endsOn < today) {
    return <span className="text-sm font-medium text-warn">Event over, stall gone</span>;
  }
  if (event.startsOn > today) {
    return <span className="text-sm text-soft">Opens {shortDate(event.startsOn)}</span>;
  }
  return <span className="text-sm font-medium text-good">Here until {shortDate(event.endsOn)}</span>;
}

function Journal({ stop }: { stop: TrailStop }) {
  const facts = [stop.items.join(", "), stop.spend !== null && rupees(stop.spend)].filter(Boolean);
  return (
    <>
      {(facts.length > 0 || stop.rating) && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[0.95rem] font-medium">
          {facts.join(" · ")}
          {stop.rating && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Star aria-hidden size={15} fill="var(--gilt)" className="text-warn" />
              {stop.rating}/5
            </span>
          )}
        </p>
      )}
      {stop.note && <p className="mt-1 max-w-prose">{stop.note}</p>}
      {stop.photoIds.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {stop.photoIds.map((id, i) => (
            <li key={id}>
              <a href={`/api/photos/${id}`}>
                {/* Photos can be private. The image optimiser has no session, so they are served directly. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/photos/${id}`}
                  alt={`Photo ${i + 1} from ${stop.spot.name}`}
                  loading="lazy"
                  className="h-36 w-auto max-w-full rounded-lg border border-rule object-cover"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
