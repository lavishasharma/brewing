"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { asUser } from "../db";
import {
  category,
  clock,
  date,
  failure,
  type FormState,
  optionalId,
  parseForm,
  pin,
  requiredText,
  text,
  veg,
  wordList,
} from "../forms";
import { composeHours, DAYS, type Day } from "../official-hours";
import { addPlace, similarPlaces } from "../queries/add-spot";
import { addClaim } from "../queries/claims";
import * as events from "../queries/events";
import { listAreas, publishOfficial as savePublished } from "../queries/spots";
import { addStop } from "../queries/trails";
import { formatDistance } from "../geo";
import { requireViewer } from "../session";
import { todayInCity } from "../time";

const EVIDENCE = "How we can tell it is yours";

const spot = z.object({
  name: requiredText("The name", 2, 80),
  category,
  cuisine: wordList("Food and drink", 6),
  veg,
  trailId: optionalId.pipe(z.uuid().nullable()),
  /** Set once someone has seen the look-alikes and says theirs is different. */
  confirmed: z.literal("yes").optional(),
  owner: z.literal("yes").optional(),
  evidence: text(EVIDENCE, 1000),
});

const place = spot.extend({ ...pin, address: text("The address", 160) });
const stall = spot.extend({
  eventId: z.uuid(),
  stallLabel: text("The stall number", 40).transform((v) => v || null),
});

/** Adds a café, restaurant, pub or festival stall, then continues where the visitor was. */
export async function addSpot(_: FormState, form: FormData): Promise<FormState> {
  const isStall = form.has("eventId");
  const { data, error } = parseForm(isStall ? stall : place, form);
  if (error !== undefined) return { error };
  if (data.owner && data.evidence.length < 10) {
    return { error: "Tell us how we can check that it is yours, in at least 10 characters." };
  }

  let result: { spotId: string } | FormState;
  try {
    const viewer = await requireViewer();
    result = await asUser(viewer.id, async (q) => {
      if (!data.confirmed) {
        const matches =
          "eventId" in data
            ? (await events.similarStalls(q, data.eventId, data.name, data.stallLabel)).map((s) => ({
                id: s.id,
                name: s.name,
                detail: s.stallLabel ? `Stall ${s.stallLabel}` : "Same event",
              }))
            : (await similarPlaces(q, data.name, data)).map((s) => ({
                id: s.id,
                name: s.name,
                detail: `${formatDistance(s.distanceM)} from your pin`,
              }));
        if (matches.length > 0) return { matches };
      }
      const spotId =
        "eventId" in data
          ? await events.addStall(q, viewer.id, data)
          : await addPlace(q, viewer.id, data);
      if (!spotId) return { error: "That event is no longer listed." };
      if (data.owner) await addClaim(q, viewer.id, spotId, data.evidence);
      if (data.trailId) await addStop(q, data.trailId, { spotId });
      return { spotId };
    });
  } catch (err) {
    return failure(err);
  }
  if (!("spotId" in result)) return result;
  redirect(data.trailId ? `/trails/${data.trailId}/edit` : `/spots/${result.spotId}`);
}

const event = z
  .object({
    name: requiredText("The event name", 3, 120),
    venue: requiredText("The venue", 2, 120),
    startsOn: date("The first day"),
    endsOn: date("The last day"),
    opensAt: clock("The opening time"),
    closesAt: clock("The closing time"),
    ...pin,
  })
  .refine((e) => e.endsOn >= e.startsOn, "The last day is before the first day.")
  .refine((e) => e.closesAt > e.opensAt, "The closing time is before the opening time.")
  .refine((e) => e.endsOn >= todayInCity(), "That event is already over.");

export async function addEvent(_: FormState, form: FormData): Promise<FormState> {
  const { data, error } = parseForm(event, form);
  if (error !== undefined) return { error };
  let id: string;
  try {
    const viewer = await requireViewer();
    id = await asUser(viewer.id, async (q) => {
      const areas = await listAreas(q);
      const distance = (a: { lat: number; lng: number }) =>
        (a.lat - data.lat) ** 2 + (a.lng - data.lng) ** 2;
      const nearest = areas.sort((a, b) => distance(a) - distance(b))[0];
      return events.addEvent(q, viewer.id, { ...data, areaId: nearest?.id ?? null });
    });
  } catch (err) {
    return failure(err);
  }
  redirect(`/events/${id}`);
}

const claim = z.object({
  spotId: z.uuid(),
  evidence: requiredText(EVIDENCE, 10, 1000),
});

export async function claimSpot(_: FormState, form: FormData): Promise<FormState> {
  const { data, error } = parseForm(claim, form);
  if (error !== undefined) return { error };
  try {
    const viewer = await requireViewer();
    await asUser(viewer.id, (q) => addClaim(q, viewer.id, data.spotId, data.evidence));
    refresh();
    return { message: "Thanks. An admin will check it." };
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      return { error: "You already have a claim waiting for this one." };
    }
    return failure(err);
  }
}

const day = z.enum(DAYS);
const official = z.object({
  spotId: z.uuid(),
  days: z.union([day.transform((d): Day[] => [d]), z.array(day)]).optional(),
  opensAt: z.string().default(""),
  closesAt: z.string().default(""),
  instagram: z
    .string()
    .trim()
    .default("")
    .transform((v) => v.replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@|\/$/g, ""))
    .pipe(z.string().regex(/^[\w.]{0,30}$/, "That does not look like an Instagram name.")),
  message: text("The message", 280),
});

/** Only the verified owner gets past the database rule behind this. */
export async function publishOfficial(_: FormState, form: FormData): Promise<FormState> {
  const { data, error } = parseForm(official, form);
  if (error !== undefined) return { error };
  const hours = composeHours(data.days ?? [], data.opensAt, data.closesAt);
  if (hours.error !== undefined) return { error: hours.error };
  try {
    const viewer = await requireViewer();
    const saved = await asUser(viewer.id, (q) =>
      savePublished(q, data.spotId, {
        ...(hours.value && { hours: hours.value }),
        ...(data.instagram && { instagram: data.instagram }),
        ...(data.message && { message: data.message }),
      }),
    );
    if (!saved) return { error: "Only the verified owner can change this." };
    refresh();
    return { message: "Published." };
  } catch (err) {
    return failure(err);
  }
}
