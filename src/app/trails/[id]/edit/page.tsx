import { ArrowDown, ArrowUp, Eye, Trash2, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryMark } from "@/components/category-mark";
import { Field } from "@/components/field";
import { ActionButton, ActionForm, FormMessage, SubmitButton } from "@/components/form";
import { MenuReader } from "@/components/menu-reader";
import { PhotoUploader } from "@/components/photo-uploader";
import { SpotPicker } from "@/components/spot-picker";
import { VisibilityTag } from "@/components/tags";
import {
  deleteTrail,
  moveStop,
  removePhoto,
  removeStop,
  saveStop,
  saveTrail,
} from "@/lib/actions/trails";
import { aiEnabled } from "@/lib/claude";
import { isUuid } from "@/lib/ids";
import { LIMITS } from "@/lib/limits";
import { listAreas } from "@/lib/queries/spots";
import { getTrail, type TrailStop } from "@/lib/queries/trails";
import { readAsViewer } from "@/lib/read";
import { describeSpot, rupees } from "@/lib/spot-text";
import { formatClock, todayInCity } from "@/lib/time";

export const metadata: Metadata = { title: "Edit trail", robots: { index: false } };

const DELHI = { lat: 28.6139, lng: 77.209, name: "central Delhi" };

export default async function EditTrailPage({ params }: PageProps<"/trails/[id]/edit">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { trail, areas } = await readAsViewer(async (q, viewer) => ({
    trail: await getTrail(q, id, viewer?.id ?? null),
    areas: await listAreas(q),
  }));
  if (!trail?.isMine) notFound();

  const last = trail.stops.at(-1);
  const area = areas.find((a) => a.id === trail.areaId) ?? DELHI;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl leading-none font-extrabold tracking-tight">{trail.title}</h1>
          <p className="mt-3">
            <VisibilityTag visibility={trail.visibility} />
          </p>
        </div>
        <Link href={`/trails/${trail.id}`} className="btn btn-line">
          <Eye aria-hidden size={18} />
          View trail
        </Link>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
        <div>
          <section aria-labelledby="stops">
            <h2 id="stops" className="text-2xl font-bold tracking-tight">
              Stops
            </h2>
            {trail.stops.length === 0 && (
              <p className="mt-2 text-soft">Add where you went first. You can reorder later.</p>
            )}
            <ol className="mt-4">
              {trail.stops.map((stop, i) => (
                <StopEditor
                  key={stop.id}
                  stop={stop}
                  index={i}
                  count={trail.stops.length}
                  readsMenus={aiEnabled()}
                />
              ))}
            </ol>
          </section>

          <section aria-labelledby="add" className="mt-8">
            <h2 id="add" className="text-2xl font-bold tracking-tight">
              Add a stop
            </h2>
            <div className="mt-3">
              <SpotPicker
                key={last?.id ?? "first"}
                trailId={trail.id}
                near={last?.spot ?? area}
                nearLabel={last ? "your last stop" : area.name}
                date={trail.walkedOn ?? todayInCity()}
                taken={trail.stops.map((stop) => stop.spot.id)}
              />
            </div>
          </section>
        </div>

        <aside className="lg:order-last">
          <ActionForm
            action={saveTrail}
            className="space-y-4 rounded-xl border border-rule bg-card p-5"
          >
            <h2 className="text-xl font-bold tracking-tight">Details</h2>
            <input type="hidden" name="trailId" value={trail.id} />
            <Field label="Title">
              <input className="input" name="title" maxLength={120} required defaultValue={trail.title} />
            </Field>
            <Field label="Summary">
              <textarea
                className="input min-h-24"
                name="summary"
                maxLength={1000}
                defaultValue={trail.summary}
                placeholder="What should someone following this know?"
              />
            </Field>
            <Field label="Neighbourhood">
              <select className="input" name="areaId" defaultValue={trail.areaId ?? ""}>
                <option value="">Somewhere else in Delhi</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date">
              <input className="input" type="date" name="walkedOn" defaultValue={trail.walkedOn ?? ""} />
            </Field>
            <fieldset>
              <legend className="mb-1 text-sm font-semibold">Who can see it</legend>
              {(
                [
                  ["private", "Only me"],
                  ["unlisted", "Anyone with the link"],
                  ["public", "Everyone, on the trails page"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex min-h-9 items-center gap-2.5">
                  <input
                    type="radio"
                    name="visibility"
                    value={value}
                    defaultChecked={trail.visibility === value}
                    className="size-4 accent-ink"
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <SubmitButton className="btn btn-ribbon w-full">Save details</SubmitButton>
            <FormMessage />
          </ActionForm>
          <div className="mt-4 text-center">
            <ActionButton
              action={deleteTrail.bind(null, trail.id)}
              confirm="Delete for good?"
              className="btn text-bad hover:underline"
            >
              <Trash2 aria-hidden size={17} />
              Delete trail
            </ActionButton>
          </div>
        </aside>
      </div>
    </div>
  );
}

function StopEditor({
  stop,
  index,
  count,
  readsMenus,
}: {
  stop: TrailStop;
  index: number;
  count: number;
  readsMenus: boolean;
}) {
  const { spot } = stop;
  const summary = [
    stop.atTime && formatClock(stop.atTime),
    stop.items.join(", "),
    stop.spend !== null && rupees(stop.spend),
  ].filter(Boolean);

  return (
    <li className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3">
      {index < count - 1 && (
        <span
          aria-hidden
          className="absolute top-5 -bottom-5 left-5 w-2 -translate-x-1/2 border-x-[1.5px] border-lead bg-gilt"
        />
      )}
      <span
        className={`relative mt-2.5 h-fit bg-paper p-0.5 ${spot.kind === "place" ? "rounded-full" : "rounded-xl"}`}
      >
        <CategoryMark category={spot.category} kind={spot.kind} />
      </span>
      <div className="mb-3 rounded-xl border border-rule bg-card">
        <div className="flex items-start gap-1 p-1.5 pl-4">
          <div className="min-w-0 flex-1 py-1.5">
            <h3 className="font-sans leading-tight font-semibold">{spot.name}</h3>
            <p className="truncate text-sm text-soft">{describeSpot(spot)}</p>
          </div>
          <IconAction
            label={`Move ${spot.name} up`}
            action={moveStop.bind(null, stop.id, "up")}
            hidden={index === 0}
          >
            <ArrowUp aria-hidden size={18} />
          </IconAction>
          <IconAction
            label={`Move ${spot.name} down`}
            action={moveStop.bind(null, stop.id, "down")}
            hidden={index === count - 1}
          >
            <ArrowDown aria-hidden size={18} />
          </IconAction>
          <IconAction
            label={`Remove ${spot.name}`}
            action={removeStop.bind(null, stop.id)}
            confirm="Remove?"
          >
            <X aria-hidden size={18} />
          </IconAction>
        </div>
        <details className="border-t border-rule">
          <summary className="px-4 py-2.5 text-sm font-medium">
            {summary.length ? summary.join(" · ") : "Add the time, what you had and a note"}
          </summary>
          <ActionForm action={saveStop} className="grid grid-cols-1 gap-4 px-4 pt-1 pb-4 sm:grid-cols-6">
            <input type="hidden" name="stopId" value={stop.id} />
            <Field label="Time" className="sm:col-span-2">
              <input className="input" type="time" name="atTime" defaultValue={stop.atTime ?? ""} />
            </Field>
            <Field label="Spent, per person" className="sm:col-span-2">
              <input
                className="input"
                type="number"
                name="spend"
                min={0}
                max={100000}
                step={1}
                inputMode="numeric"
                placeholder="₹"
                defaultValue={stop.spend ?? ""}
              />
            </Field>
            <Field label="Rating" className="sm:col-span-2">
              <select className="input" name="rating" defaultValue={stop.rating ?? ""}>
                <option value="">No rating</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} out of 5
                  </option>
                ))}
              </select>
            </Field>
            <Field label="What you had" hint="Separate with commas." className="sm:col-span-6">
              <input
                className="input"
                name="items"
                defaultValue={stop.items.join(", ")}
                placeholder="flat white, banana bread"
              />
            </Field>
            {readsMenus && (
              <div className="sm:col-span-6">
                <MenuReader />
              </div>
            )}
            <Field label="Note" className="sm:col-span-6">
              <textarea
                className="input min-h-20"
                name="note"
                maxLength={1000}
                defaultValue={stop.note}
              />
            </Field>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-6">
              <SubmitButton>Save stop</SubmitButton>
              <FormMessage />
            </div>
          </ActionForm>
          <div className="border-t border-rule px-4 py-4">
            {stop.photoIds.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-2">
                {stop.photoIds.map((photoId, i) => (
                  <li key={photoId} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private photos need the session cookie */}
                    <img
                      src={`/api/photos/${photoId}`}
                      alt={`Photo ${i + 1} from ${spot.name}`}
                      className="size-24 rounded-lg border border-rule object-cover"
                    />
                    <span className="absolute -top-2 -right-2">
                      <ActionButton
                        action={removePhoto.bind(null, photoId)}
                        label={`Remove photo ${i + 1}`}
                        className="flex size-7 items-center justify-center rounded-full border border-rule bg-card"
                      >
                        <X aria-hidden size={14} />
                      </ActionButton>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <PhotoUploader
              stopId={stop.id}
              room={LIMITS.photosPerStop - stop.photoIds.length}
            />
          </div>
        </details>
      </div>
    </li>
  );
}

function IconAction({
  label,
  action,
  hidden,
  confirm,
  children,
}: {
  label: string;
  action: React.ComponentProps<typeof ActionButton>["action"];
  hidden?: boolean;
  confirm?: string;
  children: React.ReactNode;
}) {
  if (hidden) return null;
  return (
    <ActionButton
      action={action}
      label={label}
      confirm={confirm}
      className="flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-sm font-semibold text-soft hover:bg-rule/50 hover:text-ink"
    >
      {children}
    </ActionButton>
  );
}
