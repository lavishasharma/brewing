import { Tent } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FeaturedLine, FeaturedLineSkeleton } from "@/components/featured-line";
import { TrailCard, TrailGrid, TrailGridSkeleton } from "@/components/trail-card";
import { CATEGORIES, CATEGORY_INFO, isCategory } from "@/lib/categories";
import { listEvents } from "@/lib/queries/events";
import { listAreas } from "@/lib/queries/spots";
import { listTrails } from "@/lib/queries/trails";
import { readPublic } from "@/lib/read";
import { shortDate } from "@/lib/spot-text";
import { todayInCity } from "@/lib/time";

export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <section className="bg-board text-on-board">
        <div className="mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6 sm:pt-16">
          <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-[1.25fr_1fr] lg:gap-12">
            <h1 className="text-[clamp(3.1rem,10vw,6.75rem)] leading-[0.88] font-extrabold tracking-[-0.05em]">
              Next stop:
              <br />
              <span className="text-signal">lunch.</span>
            </h1>
            <div className="max-w-md lg:pb-2">
              <p className="text-lg text-board-soft">
                Journal a café walk, pub crawl or food marathon as one line across Delhi. Then
                borrow someone else’s.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/plan" className="btn btn-signal">
                  Plan my day
                </Link>
                <Link href="/trails/new" className="btn btn-board">
                  Log a day
                </Link>
              </div>
            </div>
          </div>
          <Suspense fallback={<FeaturedLineSkeleton />}>
            <Featured />
          </Suspense>
        </div>
      </section>

      <Suspense>
        <LiveEvents />
      </Suspense>

      <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6" aria-labelledby="trails">
        <h2 id="trails" className="text-3xl font-bold tracking-tight">
          Trails to borrow
        </h2>
        <Suspense fallback={<div className="mt-6"><TrailGridSkeleton /></div>}>
          <Feed searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}

/** The most popular trail right now, preferring one that mixes places and stalls. */
async function Featured() {
  const trails = await readPublic((q) => listTrails(q, { limit: 8 }));
  const trail =
    trails.find((t) => t.stops.length >= 4 && t.stops.some((s) => s.kind === "kiosk")) ??
    trails.find((t) => t.stops.length >= 3);
  return trail ? <FeaturedLine trail={trail} /> : null;
}

async function LiveEvents() {
  const events = await readPublic((q) => listEvents(q, todayInCity(), 6));
  const live = events.filter((e) => e.status === "live");
  if (live.length === 0) return null;
  return (
    <div className="bg-signal text-on-signal">
      <ul className="mx-auto max-w-6xl px-4 sm:px-6">
        {live.map((event) => (
          <li key={event.id}>
            <Link
              href={`/events/${event.id}`}
              className="group flex flex-wrap items-center gap-x-3 gap-y-0.5 py-3"
            >
              <Tent aria-hidden size={20} className="shrink-0" />
              <span className="font-bold group-hover:underline">On now: {event.name}</span>
              <span className="text-[0.95rem]">
                {event.stallCount} stalls at {event.venue} until {shortDate(event.endsOn)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

type FeedParams = { area?: string; type?: string; events?: string; sort?: string };

async function Feed({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const raw = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const params: FeedParams = {
    area: one(raw.area),
    type: one(raw.type),
    events: one(raw.events),
    sort: one(raw.sort),
  };

  const [areas, trails] = await readPublic(async (q) => [
    await listAreas(q, { withTrails: true }),
    await listTrails(q, {
      areaId: params.area,
      category: isCategory(params.type) ? params.type : undefined,
      withEvent: params.events === "1",
      sort: params.sort === "new" ? "new" : "trending",
    }),
  ]);

  const link = (change: Partial<FeedParams>) => {
    const next = Object.entries({ ...params, ...change }).filter(([, v]) => v);
    return next.length ? `/?${new URLSearchParams(next as [string, string][])}` : "/";
  };
  const filtered = params.area || params.type || params.events;

  return (
    <>
      <div className="mt-4 flex flex-col gap-3">
        <FilterRow label="Neighbourhood">
          <Chip href={link({ area: undefined })} active={!params.area}>
            All of Delhi
          </Chip>
          {areas.map((a) => (
            <Chip key={a.id} href={link({ area: a.id })} active={params.area === a.id}>
              {a.name}
            </Chip>
          ))}
        </FilterRow>
        <FilterRow label="Kind of stop">
          {CATEGORIES.map((c) => (
            <Chip
              key={c}
              href={link({ type: params.type === c ? undefined : c })}
              active={params.type === c}
            >
              {CATEGORY_INFO[c].label}
            </Chip>
          ))}
          <Chip
            href={link({ events: params.events ? undefined : "1" })}
            active={Boolean(params.events)}
          >
            Festival stalls
          </Chip>
        </FilterRow>
      </div>
      <div className="mt-6 mb-4 flex items-baseline justify-between gap-4 border-t border-rule pt-4">
        <p className="text-sm text-soft">
          {trails.length === 1 ? "1 trail" : `${trails.length} trails`}
        </p>
        <p className="flex gap-4 text-sm font-medium">
          <SortLink href={link({ sort: undefined })} active={params.sort !== "new"}>
            Trending
          </SortLink>
          <SortLink href={link({ sort: "new" })} active={params.sort === "new"}>
            Newest
          </SortLink>
        </p>
      </div>
      {trails.length > 0 ? (
        <TrailGrid>
          {trails.map((trail) => (
            <TrailCard key={trail.id} trail={trail} />
          ))}
        </TrailGrid>
      ) : (
        <div className="rounded-xl border border-dashed border-rule px-6 py-12 text-center">
          <p className="text-lg font-medium">No trails match yet.</p>
          <p className="mt-1 text-soft">
            {filtered ? "Clear a filter, or be the first to log one here." : "Be the first to log one."}
          </p>
          <div className="mt-4 flex justify-center gap-3">
            {filtered && (
              <Link href="/" className="btn btn-line">
                Clear filters
              </Link>
            )}
            <Link href="/trails/new" className="btn btn-signal">
              Log a day
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <ul
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {children}
    </ul>
  );
}

function Chip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        aria-current={active || undefined}
        className={`flex min-h-9 items-center rounded-full border px-3.5 text-sm font-medium whitespace-nowrap ${
          active
            ? "border-ink bg-ink text-paper"
            : "border-rule bg-card text-ink hover:border-soft"
        }`}
      >
        {children}
      </Link>
    </li>
  );
}

function SortLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active || undefined}
      className={active ? "text-ink" : "text-soft hover:text-ink"}
    >
      {children}
    </Link>
  );
}
