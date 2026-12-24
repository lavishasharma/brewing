import { BadgeCheck, Clock, ExternalLink, Leaf, MapPin, Navigation, Plus, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryMark } from "@/components/category-mark";
import { Field } from "@/components/field";
import { ActionForm, FormMessage, SubmitButton } from "@/components/form";
import { RouteMap } from "@/components/route-map";
import { SpotRow } from "@/components/spot-row";
import { OfficialTag, SampleTag } from "@/components/tags";
import { TrailCard, TrailGrid } from "@/components/trail-card";
import { claimSpot, publishOfficial } from "@/lib/actions/spots";
import { CATEGORY_INFO } from "@/lib/categories";
import { walkingMinutes } from "@/lib/geo";
import { googleMapsUrl } from "@/lib/google-maps";
import { isUuid } from "@/lib/ids";
import { DAY_NAMES, DAYS, readHours } from "@/lib/official-hours";
import { openNow } from "@/lib/open-now";
import { listMyClaims } from "@/lib/queries/claims";
import { getSpot, nearbySpots, type SpotDetail, vendorAppearances } from "@/lib/queries/spots";
import { listTrails } from "@/lib/queries/trails";
import { readAsViewer, readPublic } from "@/lib/read";
import { rupees, shortDate } from "@/lib/spot-text";
import { formatClock, formatDateRange, todayInCity } from "@/lib/time";

type Props = PageProps<"/spots/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const spot = isUuid(id) ? await readPublic((q) => getSpot(q, id, null)) : null;
  return { title: spot?.name ?? "Place" };
}

const VEG = {
  only: "Vegetarian only",
  yes: "Vegetarian options",
  no: "No vegetarian options listed",
} as const;

export default async function SpotPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const data = await readAsViewer(async (q, viewer) => {
    const today = todayInCity();
    const spot = await getSpot(q, id, viewer?.id ?? null);
    if (!spot) return null;
    return {
      today,
      spot,
      trails: await listTrails(q, { spotId: id, limit: 6 }),
      appearances: spot.kind === "kiosk" ? await vendorAppearances(q, id) : [],
      claim: viewer
        ? (await listMyClaims(q, viewer.id)).find((c) => c.spotId === id && c.status === "pending")
        : undefined,
      nearby: await nearbySpots(q, {
        near: spot,
        radiusM: 1000,
        date: today,
        categories: ["cafe", "restaurant", "quick_bite", "dessert", "bar"],
        excludeId: id,
        limit: 6,
      }),
    };
  });
  if (!data) notFound();
  const { today, spot, trails, appearances, claim, nearby } = data;
  const open = openNow(spot);
  const mapsUrl = googleMapsUrl(spot);

  return (
    <article className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      <header className="flex items-start gap-4 sm:gap-5">
        <CategoryMark category={spot.category} kind={spot.kind} size={60} />
        <div>
          <h1 className="text-4xl leading-none font-extrabold tracking-tight sm:text-5xl">
            {spot.name}
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-soft">
            <span>
              {[CATEGORY_INFO[spot.category].label, spot.cuisine.join(", "), spot.areaName]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {spot.isClaimed && <OfficialTag />}
            {spot.isSample && <SampleTag />}
          </p>
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-12">
        <div className="space-y-10">
          <div>
            {spot.official.message && (
              <p className="mb-5 rounded-xl border border-good px-4 py-3">
                <span className="mb-0.5 flex items-center gap-1.5 text-sm font-semibold text-good">
                  <BadgeCheck aria-hidden size={16} />
                  From the owner
                </span>
                {spot.official.message}
              </p>
            )}
            <ul className="space-y-3">
              <Fact icon={Clock}>
                <span className={open.isOpen ? "font-medium text-good" : "font-medium"}>
                  {open.text}
                </span>
                {!open.known && (
                  <span className="text-soft">
                    {" "}
                    (typical for a {CATEGORY_INFO[spot.category].label.toLowerCase()}, nobody has
                    confirmed it)
                  </span>
                )}
              </Fact>
              {spot.event && (
                <Fact icon={MapPin}>
                  {spot.stallLabel ? `Stall ${spot.stallLabel} at ` : "At "}
                  <Link
                    href={`/events/${spot.event.id}`}
                    className="font-medium underline underline-offset-4"
                  >
                    {spot.event.name}
                  </Link>
                  , {formatDateRange(spot.event.startsOn, spot.event.endsOn)}
                  {spot.event.endsOn < today && (
                    <span className="font-medium text-warn"> (over)</span>
                  )}
                </Fact>
              )}
              {spot.address && <Fact icon={MapPin}>{spot.address}</Fact>}
              {mapsUrl && (
                <Fact icon={Navigation}>
                  <a className="underline underline-offset-4" href={mapsUrl} rel="noreferrer">
                    Open in Google Maps
                  </a>
                </Fact>
              )}
              {spot.veg && <Fact icon={Leaf}>{VEG[spot.veg]}</Fact>}
              {spot.averageSpend !== null && (
                <Fact icon={Wallet}>
                  Visitors spent about {rupees(spot.averageSpend)} per person
                </Fact>
              )}
              {spot.official.instagram && (
                <Fact icon={ExternalLink}>
                  <a
                    className="underline underline-offset-4"
                    href={`https://www.instagram.com/${spot.official.instagram}/`}
                    rel="noreferrer nofollow"
                  >
                    @{spot.official.instagram} on Instagram
                  </a>
                </Fact>
              )}
            </ul>
          </div>

          {appearances.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold tracking-tight">Also seen at</h2>
              <ul className="mt-3 space-y-2">
                {appearances.map((a) => (
                  <li key={a.spotId}>
                    <Link href={`/spots/${a.spotId}`} className="font-medium underline underline-offset-4">
                      {a.eventName}
                    </Link>{" "}
                    <span className="text-soft">
                      {a.venue}, {formatDateRange(a.startsOn, a.endsOn)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {nearby.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold tracking-tight">Next door</h2>
              <ul className="mt-3 -mx-2 grid grid-cols-1 sm:grid-cols-2">
                {nearby.map((n) => (
                  <SpotRow key={n.id} spot={n} end={`${walkingMinutes(spot, n)} min`} />
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-5">
          <RouteMap
            title={`Map of ${spot.name}`}
            className="h-72"
            points={[{ lat: spot.lat, lng: spot.lng, category: spot.category, kind: spot.kind, label: spot.name }]}
          />
          <Ownership spot={spot} isWaiting={Boolean(claim)} />
        </div>
      </div>

      <section className="mt-14">
        <h2 className="text-2xl font-bold tracking-tight">Trails that stop here</h2>
        {trails.length > 0 ? (
          <div className="mt-4">
            <TrailGrid>
              {trails.map((trail) => (
                <TrailCard key={trail.id} trail={trail} />
              ))}
            </TrailGrid>
          </div>
        ) : (
          <p className="mt-2 flex flex-wrap items-center gap-4 text-soft">
            None yet.
            <Link href="/trails/new" className="btn btn-line">
              <Plus aria-hidden size={18} />
              Log a day
            </Link>
          </p>
        )}
      </section>
    </article>
  );
}

function Fact({ icon: Icon, children }: { icon: typeof Clock; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <Icon aria-hidden size={20} className="mt-0.5 shrink-0 text-soft" />
      <span>{children}</span>
    </li>
  );
}

function Ownership({ spot, isWaiting }: { spot: SpotDetail; isWaiting: boolean }) {
  if (spot.claimedByMe) return <OwnerForm spot={spot} />;
  if (spot.isClaimed) return null;
  if (isWaiting) {
    return (
      <p className="rounded-xl border border-rule bg-card p-5">
        <span className="block font-semibold">Your claim is waiting</span>
        <span className="text-soft">An admin will check it before the listing becomes yours.</span>
      </p>
    );
  }
  return (
    <details className="rounded-xl border border-rule bg-card">
      <summary className="px-5 py-3.5 font-semibold">
        Is this your {spot.kind === "kiosk" ? "stall" : "place"}?
      </summary>
      <ActionForm action={claimSpot} className="space-y-4 px-5 pb-5">
        <p className="text-soft">
          Claim it to publish your hours and a message. Visitors’ notes and ratings stay theirs.
        </p>
        <input type="hidden" name="spotId" value={spot.id} />
        <Field label="How can we tell it is yours?" hint="A website, a menu or an Instagram page that names you.">
          <textarea className="input min-h-24" name="evidence" minLength={10} maxLength={1000} required />
        </Field>
        <SubmitButton>Send claim</SubmitButton>
        <FormMessage />
      </ActionForm>
    </details>
  );
}

function OwnerForm({ spot }: { spot: SpotDetail }) {
  const hours = readHours(spot.official.hours);
  return (
    <ActionForm action={publishOfficial} className="space-y-4 rounded-xl border border-good bg-card p-5">
      <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
        <BadgeCheck aria-hidden size={20} className="text-good" />
        Your listing
      </h2>
      <input type="hidden" name="spotId" value={spot.id} />
      {spot.kind === "place" ? (
        <>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Open on</legend>
            <div className="flex flex-wrap gap-x-4">
              {DAYS.map((day) => (
                <label key={day} className="flex min-h-9 items-center gap-1.5">
                  <input
                    type="checkbox"
                    name="days"
                    value={day}
                    defaultChecked={hours.days.includes(day)}
                    className="size-4 accent-ink"
                  />
                  {DAY_NAMES[day]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Opens">
              <input className="input" type="time" name="opensAt" defaultValue={hours.opensAt} />
            </Field>
            <Field label="Closes">
              <input className="input" type="time" name="closesAt" defaultValue={hours.closesAt} />
            </Field>
          </div>
        </>
      ) : (
        spot.event && (
          <p className="text-sm text-soft">
            Your hours follow the event: {formatClock(spot.event.opensAt)} to{" "}
            {formatClock(spot.event.closesAt)}, until {shortDate(spot.event.endsOn)}.
          </p>
        )
      )}
      <Field label="Instagram">
        <input className="input" name="instagram" defaultValue={spot.official.instagram} placeholder="yourplace" />
      </Field>
      <Field label="Message to visitors">
        <textarea className="input min-h-20" name="message" maxLength={280} defaultValue={spot.official.message} />
      </Field>
      <SubmitButton>Publish</SubmitButton>
      <FormMessage />
    </ActionForm>
  );
}
