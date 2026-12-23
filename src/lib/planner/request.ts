import { z } from "zod";
import { CATEGORIES } from "../categories";
import { isClock, isDate, toMinutes } from "../time";

export const MAX_WANTS = 6;

const rupees = "The budget has to be between ₹100 and ₹50,000.";

export const planRequest = z
  .object({
    areaId: z.string().min(1, "Pick a neighbourhood.").max(60),
    date: z.string().refine(isDate, "Pick a valid date."),
    start: z.string().refine(isClock, "Pick a start time."),
    /** An end before the start means after midnight. */
    end: z.string().refine(isClock, "Pick an end time."),
    /** Rupees per person for the whole day. */
    budget: z.int(rupees).min(100, rupees).max(50_000, rupees),
    diet: z.enum(["any", "vegetarian"]),
    /** What to have, in order. The plan gets exactly one stop for each. */
    wants: z
      .array(z.enum(CATEGORIES))
      .min(1, "Add at least one stop.")
      .max(MAX_WANTS, `A plan can have up to ${MAX_WANTS} stops.`),
    /** Free text, e.g. "independent places, something spicy". */
    vibe: z.string().trim().max(200, "Keep the mood under 200 characters."),
    /** Longest walk between two stops, in minutes. */
    maxWalk: z.int().min(5).max(45),
    includeEvents: z.boolean(),
  })
  .refine((r) => length(r) >= 60, "Leave at least an hour between start and end.")
  .refine((r) => length(r) <= 16 * 60, "Keep the day under 16 hours.");

export type PlanRequest = z.infer<typeof planRequest>;

type Clocks = { start: string; end: string };

/** The day's window in minutes after midnight. `to` passes 1440 after midnight. */
export function planWindow({ start, end }: Clocks): { from: number; to: number } {
  const from = toMinutes(start);
  const to = toMinutes(end);
  return { from, to: to <= from ? to + 1440 : to };
}

function length(clocks: Clocks): number {
  const { from, to } = planWindow(clocks);
  return to - from;
}
