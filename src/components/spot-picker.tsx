"use client";

import { LocateFixed, Plus, Search, Tent } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { addStop } from "@/lib/actions/trails";
import { formatDistance, type LatLng } from "@/lib/geo";
import type { NearbySpot } from "@/lib/queries/spots";
import { describeSpot } from "@/lib/spot-text";
import { CategoryMark } from "./category-mark";
import { Spinner } from "./form";

type Found = { spots: NearbySpot[]; events: { id: string; name: string }[] };

/** Finds the next stop: places and festival stalls in one list, closest first. */
export function SpotPicker({
  trailId,
  near,
  nearLabel,
  date,
  taken,
}: {
  trailId: string;
  near: LatLng;
  /** "your last stop", "Khan Market"... */
  nearLabel: string;
  date: string;
  /** Spots already on the trail. Not suggested again, but still found by name. */
  taken: string[];
}) {
  const [text, setText] = useState("");
  const [origin, setOrigin] = useState({ ...near, label: nearLabel });
  const [found, setFound] = useState<Found>();
  const [problem, setProblem] = useState<string>();
  const [adding, setAdding] = useState<string>();
  const [pending, start] = useTransition();

  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(
      async () => {
        const params = new URLSearchParams({
          q: text,
          lat: String(origin.lat),
          lng: String(origin.lng),
          date,
        });
        try {
          const res = await fetch(`/api/spots?${params}`, { signal: abort.signal });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          setFound((await res.json()) as Found);
          setProblem(undefined);
        } catch {
          if (!abort.signal.aborted) setProblem("Search is not working right now. Try again.");
        }
      },
      text ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [text, origin, date]);

  const locate = () =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        setOrigin({ lat: coords.latitude, lng: coords.longitude, label: "you" }),
      () => setProblem("Your browser did not share a location."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );

  const add = (spotId: string) => {
    setAdding(spotId);
    start(async () => {
      const result = await addStop(trailId, spotId);
      setProblem(result.error);
      if (!result.error) setText("");
    });
  };

  const spots = found?.spots.filter((spot) => text || !taken.includes(spot.id));

  return (
    <div>
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Search places and stalls</span>
          <Search
            aria-hidden
            size={18}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-soft"
          />
          <input
            type="search"
            className="input pl-9"
            placeholder="Search by name, food or event"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <button type="button" onClick={locate} className="btn btn-line btn-sm" title="Search around me">
          <LocateFixed aria-hidden size={18} />
          <span className="sr-only sm:not-sr-only">Around me</span>
        </button>
      </div>

      <p role="status" className="mt-3 text-sm text-soft">
        {problem ??
          (!spots
            ? "Looking around…"
            : spots.length === 0
              ? `Nothing found near ${origin.label}.`
              : text
                ? `Closest matches to ${origin.label}`
                : `Close to ${origin.label}`)}
      </p>

      {spots && spots.length > 0 && (
        <ul className="mt-1 max-h-96 divide-y divide-rule overflow-y-auto rounded-xl border border-rule bg-card">
          {spots.map((spot) => (
            <li key={spot.id} className="flex items-center gap-3 px-3 py-2">
              <CategoryMark category={spot.category} kind={spot.kind} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{spot.name}</p>
                <p className="truncate text-sm text-soft">
                  <span className="tabular-nums">{formatDistance(spot.distanceM)}</span> ·{" "}
                  {describeSpot(spot)}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-line btn-sm"
                disabled={pending}
                onClick={() => add(spot.id)}
                aria-label={`Add ${spot.name}`}
              >
                {pending && adding === spot.id ? <Spinner /> : <Plus aria-hidden size={18} />}
                Add
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {found?.events.map((event) => (
          <Link
            key={event.id}
            href={`/spots/new?event=${event.id}&trail=${trailId}`}
            className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-4"
          >
            <Tent aria-hidden size={16} />
            Add a stall at {event.name}
          </Link>
        ))}
        <Link
          href={`/spots/new?trail=${trailId}`}
          className="font-medium text-soft underline underline-offset-4 hover:text-ink"
        >
          Not listed? Add a place
        </Link>
      </div>
    </div>
  );
}
