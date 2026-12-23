"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { asUser } from "../db";
import {
  clock,
  date,
  failure,
  type FormState,
  optionalClock,
  optionalDate,
  optionalId,
  parseForm,
  requiredText,
  text,
  wordList,
} from "../forms";
import { isUuid } from "../ids";
import { LimitError, LIMITS } from "../limits";
import * as trails from "../queries/trails";
import { requireViewer, type Viewer } from "../session";

// Every action checks who is asking, and the database checks again: a query for
// someone else's trail finds no rows (db/migrations/0002_access_rules.sql).

const NOT_FOUND: FormState = { error: "That trail is no longer there." };

const newTrail = z.object({
  title: requiredText("The title", 1, 120),
  areaId: optionalId,
  walkedOn: optionalDate,
});

export async function createTrail(_: FormState, form: FormData): Promise<FormState> {
  const { data, error } = parseForm(newTrail, form);
  if (error !== undefined) return { error };
  let id: string;
  try {
    const viewer = await requireViewer();
    id = await asUser(viewer.id, async (q) => {
      await checkTrailLimit(q, viewer);
      return trails.createTrail(q, viewer.id, data);
    });
  } catch (err) {
    return failure(err);
  }
  redirect(`/trails/${id}/edit`);
}

const keptPlan = z.object({
  title: requiredText("The title", 1, 120),
  summary: text("The summary", 1000),
  areaId: z.string().max(60),
  walkedOn: date("The day"),
  stops: z
    .array(z.object({ spotId: z.uuid(), atTime: clock("The time") }))
    .min(1)
    .max(LIMITS.stopsPerTrail),
});

/** Turns a plan into a private trail, ready to be filled in on the day. */
export async function keepPlan(plan: z.input<typeof keptPlan>): Promise<FormState> {
  const { data, error } = keptPlan.safeParse(plan);
  if (error) return { error: "That plan cannot be saved. Make a new one." };
  let id: string;
  try {
    const viewer = await requireViewer();
    id = await asUser(viewer.id, async (q) => {
      await checkTrailLimit(q, viewer);
      return trails.createTrail(q, viewer.id, { ...data, origin: "planner" });
    });
  } catch (err) {
    return failure(err);
  }
  redirect(`/trails/${id}`);
}

async function checkTrailLimit(q: Parameters<typeof trails.createTrail>[0], viewer: Viewer) {
  const [{ count }] = await q<{ count: number }>(
    "select count(*)::int as count from trails where user_id = $1::text::uuid",
    [viewer.id],
  );
  if (count >= LIMITS.trailsPerPerson) {
    throw new LimitError(`This demo keeps up to ${LIMITS.trailsPerPerson} trails per person.`);
  }
}

const trailDetails = newTrail.extend({
  trailId: z.uuid(),
  summary: text("The summary", 1000),
  visibility: z.enum(["private", "unlisted", "public"], { error: "Pick who can see it." }),
});

export async function saveTrail(_: FormState, form: FormData): Promise<FormState> {
  const { data, error } = parseForm(trailDetails, form);
  if (error !== undefined) return { error };
  try {
    const viewer = await requireViewer();
    const result = await asUser(viewer.id, async (q): Promise<FormState> => {
      const trail = await trails.getTrail(q, data.trailId, viewer.id);
      if (!trail?.isMine) return NOT_FOUND;
      if (data.visibility !== "private" && trail.stops.length === 0) {
        return { error: "Add at least one stop before you share it." };
      }
      await trails.updateTrail(q, data.trailId, data);
      return {
        message: {
          private: "Saved. Only you can see it.",
          unlisted: "Saved. Anyone with the link can see it.",
          public: "Saved. It is now on the public trails page.",
        }[data.visibility],
      };
    });
    refresh();
    return result;
  } catch (err) {
    return failure(err);
  }
}

export async function deleteTrail(trailId: string): Promise<FormState> {
  if (!isUuid(trailId)) return NOT_FOUND;
  try {
    const viewer = await requireViewer();
    if (!(await asUser(viewer.id, (q) => trails.deleteTrail(q, trailId)))) return NOT_FOUND;
  } catch (err) {
    return failure(err);
  }
  redirect("/me");
}

export async function addStop(trailId: string, spotId: string): Promise<FormState> {
  if (!isUuid(trailId) || !isUuid(spotId)) return NOT_FOUND;
  try {
    const viewer = await requireViewer();
    await asUser(viewer.id, async (q) => {
      const [{ count }] = await q<{ count: number }>(
        "select count(*)::int as count from stops where trail_id = $1::text::uuid",
        [trailId],
      );
      if (count >= LIMITS.stopsPerTrail) {
        throw new LimitError(`A trail can have up to ${LIMITS.stopsPerTrail} stops.`);
      }
      await trails.addStop(q, trailId, { spotId });
    });
    refresh();
    return {};
  } catch (err) {
    return failure(err);
  }
}

const stopDetails = z.object({
  stopId: z.uuid(),
  atTime: optionalClock,
  items: wordList("What you had", 12),
  rating: z
    .enum(["", "1", "2", "3", "4", "5"], { error: "Pick a rating from 1 to 5." })
    .default("")
    .transform((v) => (v ? Number(v) : null)),
  note: text("The note", 1000),
  spend: z
    .string()
    .default("")
    .transform((v) => (v.trim() === "" ? null : Number(v)))
    .pipe(
      z
        .number({ error: "What you spent should be a number." })
        .int("Leave out the paise.")
        .min(0, "What you spent cannot be negative.")
        .max(100_000, "That looks like too much for one stop.")
        .nullable(),
    ),
});

export async function saveStop(_: FormState, form: FormData): Promise<FormState> {
  const { data, error } = parseForm(stopDetails, form);
  if (error !== undefined) return { error };
  try {
    const viewer = await requireViewer();
    const saved = await asUser(viewer.id, (q) => trails.updateStop(q, data.stopId, data));
    if (!saved) return NOT_FOUND;
    refresh();
    return { message: "Stop saved." };
  } catch (err) {
    return failure(err);
  }
}

export async function moveStop(stopId: string, direction: "up" | "down"): Promise<FormState> {
  if (!isUuid(stopId)) return NOT_FOUND;
  try {
    const viewer = await requireViewer();
    await asUser(viewer.id, (q) => trails.moveStop(q, stopId, direction === "up" ? "up" : "down"));
    refresh();
    return {};
  } catch (err) {
    return failure(err);
  }
}

export async function removeStop(stopId: string): Promise<FormState> {
  if (!isUuid(stopId)) return NOT_FOUND;
  try {
    const viewer = await requireViewer();
    await asUser(viewer.id, (q) => trails.removeStop(q, stopId));
    refresh();
    return {};
  } catch (err) {
    return failure(err);
  }
}

export async function removePhoto(photoId: string): Promise<FormState> {
  if (!isUuid(photoId)) return NOT_FOUND;
  try {
    const viewer = await requireViewer();
    await asUser(viewer.id, (q) => trails.removePhoto(q, photoId));
    refresh();
    return {};
  } catch (err) {
    return failure(err);
  }
}

export async function toggleSave(trailId: string): Promise<FormState> {
  if (!isUuid(trailId)) return NOT_FOUND;
  try {
    const viewer = await requireViewer();
    await asUser(viewer.id, (q) => trails.toggleSave(q, viewer.id, trailId));
    refresh();
    return {};
  } catch (err) {
    return failure(err);
  }
}

/** Copies the route into a private trail of the visitor's own, ready to edit. */
export async function copyTrail(trailId: string): Promise<FormState> {
  if (!isUuid(trailId)) return NOT_FOUND;
  let copy: string | null;
  try {
    const viewer = await requireViewer();
    copy = await asUser(viewer.id, async (q) => {
      await checkTrailLimit(q, viewer);
      return trails.copyTrail(q, viewer.id, trailId);
    });
  } catch (err) {
    return failure(err);
  }
  if (!copy) return NOT_FOUND;
  redirect(`/trails/${copy}/edit`);
}
