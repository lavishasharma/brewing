"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addSpot } from "@/lib/actions/spots";
import { addStop } from "@/lib/actions/trails";
import { CATEGORIES, CATEGORY_INFO } from "@/lib/categories";
import type { LatLng } from "@/lib/geo";
import { Choice, Field } from "./field";
import { ActionButton, ActionForm, FormMessage, SubmitButton, useFormState } from "./form";
import { PinPicker } from "./pin-picker";

/** Adds a place, or a stall when `event` is given. */
export function AddSpotForm({
  event,
  trailId,
  start,
}: {
  event?: { id: string; name: string };
  trailId?: string;
  start: LatLng;
}) {
  const [isOwner, setIsOwner] = useState(false);
  const noun = event ? "stall" : "place";
  return (
    <ActionForm action={addSpot} className="space-y-5">
      {event && <input type="hidden" name="eventId" value={event.id} />}
      {trailId && <input type="hidden" name="trailId" value={trailId} />}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Field label={event ? "Stall name" : "Name"} className={event ? "sm:col-span-2" : "sm:col-span-3"}>
          <input className="input" name="name" minLength={2} maxLength={80} required />
        </Field>
        {event && (
          <Field label="Stall number">
            <input className="input" name="stallLabel" maxLength={40} placeholder="B4" />
          </Field>
        )}
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Kind</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c, i) => (
            <Choice
              key={c}
              name="category"
              value={c}
              label={CATEGORY_INFO[c].label}
              defaultChecked={event ? c === "quick_bite" : i === 0}
            />
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Food and drink" hint="Separate with commas.">
          <input className="input" name="cuisine" placeholder="momos, thukpa" />
        </Field>
        <Field label="Vegetarian">
          <select className="input" name="veg" defaultValue="">
            <option value="">Not sure</option>
            <option value="only">Vegetarian only</option>
            <option value="yes">Has vegetarian options</option>
            <option value="no">No vegetarian options</option>
          </select>
        </Field>
      </div>
      {!event && (
        <>
          <Field label="Address">
            <input className="input" name="address" maxLength={160} placeholder="Optional" />
          </Field>
          <PinPicker start={start} />
        </>
      )}
      <div className="rounded-xl border border-rule bg-card px-4 py-3">
        <label className="flex min-h-9 items-center gap-2.5 font-medium">
          <input
            type="checkbox"
            name="owner"
            value="yes"
            checked={isOwner}
            onChange={(e) => setIsOwner(e.target.checked)}
            className="size-4 accent-ink"
          />
          This is my {noun}
        </label>
        {isOwner && (
          <div className="pt-2 pb-1">
            <Field
              label="How can we tell it is yours?"
              hint="An admin checks this before the listing turns official."
            >
              <textarea className="input min-h-20" name="evidence" minLength={10} maxLength={1000} required />
            </Field>
          </div>
        )}
      </div>
      <Matches trailId={trailId} noun={noun} />
      <FormMessage />
    </ActionForm>
  );
}

/** The submit button, or the look-alikes to choose from first. */
function Matches({ trailId, noun }: { trailId?: string; noun: string }) {
  const { state } = useFormState();
  const router = useRouter();
  if (!state.matches) return <SubmitButton>Add {noun}</SubmitButton>;
  return (
    <div role="alert" className="rounded-xl border border-soft bg-card p-4">
      <p className="font-semibold">Is it one of these?</p>
      <ul className="my-2 divide-y divide-rule">
        {state.matches.map((match) => (
          <li key={match.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <span className="flex-1">
              <span className="font-medium">{match.name}</span>{" "}
              <span className="text-sm text-soft">{match.detail}</span>
            </span>
            {trailId ? (
              <ActionButton
                action={async () => {
                  const result = await addStop(trailId, match.id);
                  if (!result.error) router.push(`/trails/${trailId}/edit`);
                  return result;
                }}
              >
                Use this one
              </ActionButton>
            ) : (
              <Link href={`/spots/${match.id}`} className="btn btn-line">
                Open it
              </Link>
            )}
          </li>
        ))}
      </ul>
      <SubmitButton name="confirmed" value="yes" className="btn btn-line">
        No, mine is different
      </SubmitButton>
    </div>
  );
}
