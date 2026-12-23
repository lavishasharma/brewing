import { z } from "zod";
import { CATEGORIES } from "./categories";
import { LimitError } from "./limits";
import { isClock, isDate } from "./time";

export type FormState = {
  error?: string;
  message?: string;
  /** Existing spots that look like the one being added. */
  matches?: { id: string; name: string; detail: string }[];
};

/** Validates a submitted form and returns the first problem in plain words. */
export function parseForm<S extends z.ZodType>(
  schema: S,
  form: FormData,
): { data: z.infer<S>; error?: undefined } | { data?: undefined; error: string } {
  const values: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    const all = form.getAll(key);
    values[key] = all.length > 1 ? all : all[0];
  }
  const result = schema.safeParse(values);
  if (result.success) return { data: result.data };
  return { error: result.error.issues[0]?.message ?? "Check the form and try again." };
}

/** Turns an unexpected error into something safe to show. */
export function failure(error: unknown): FormState {
  if (error instanceof LimitError) return { error: error.message };
  console.error(error);
  return { error: "That did not save. Please try again." };
}

const tooLong = (label: string, max: number) => `${label} can have at most ${max} characters.`;

export const text = (label: string, max: number) =>
  z.string().trim().max(max, tooLong(label, max)).default("");

export const requiredText = (label: string, min: number, max: number) =>
  z
    .string({ error: `${label} is missing.` })
    .trim()
    .min(min, min === 1 ? `${label} is missing.` : `${label} needs at least ${min} characters.`)
    .max(max, tooLong(label, max));

export const optionalId = z
  .string()
  .max(60)
  .default("")
  .transform((v) => v || null);

export const optionalDate = z
  .string()
  .default("")
  .refine((v) => v === "" || isDate(v), "Pick a valid date.")
  .transform((v) => v || null);

export const date = (label: string) =>
  z.string({ error: `${label} is missing.` }).refine(isDate, `${label} is not a valid date.`);

export const clock = (label: string) =>
  z.string({ error: `${label} is missing.` }).refine(isClock, `${label} is not a valid time.`);

export const optionalClock = z
  .string()
  .default("")
  .refine((v) => v === "" || isClock(v), "Pick a valid time.")
  .transform((v) => v || null);

/** "aloo tikki, chai" -> ["aloo tikki", "chai"] */
export const wordList = (label: string, maxItems: number) =>
  z
    .string()
    .default("")
    .transform((v) => [...new Set(v.split(",").map((s) => s.trim()).filter(Boolean))])
    .pipe(
      z
        .array(z.string().max(60, tooLong(`Each entry in “${label}”`, 60)))
        .max(maxItems, `“${label}” can have at most ${maxItems} entries.`),
    );

export const category = z.enum(CATEGORIES, { error: "Pick what kind of place it is." });

export const veg = z
  .enum(["only", "yes", "no", ""], { error: "Pick a vegetarian option." })
  .default("")
  .transform((v) => v || null);

const OUTSIDE = "The map pin has to be in or around Delhi.";

/** The app covers Delhi and its neighbours, so a pin further out is a mistake. */
export const pin = {
  lat: z.coerce.number({ error: OUTSIDE }).min(28.2, OUTSIDE).max(29, OUTSIDE),
  lng: z.coerce.number({ error: OUTSIDE }).min(76.8, OUTSIDE).max(77.7, OUTSIDE),
};
