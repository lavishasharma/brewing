import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { askClaude, type Effort } from "../claude";
import type { Meter } from "../queries/ai-calls";
import type { Area } from "../queries/spots";
import { type Candidate, MAX_CANDIDATES } from "./candidates";
import { type Checked, checkPlan, type Draft, type Problem } from "./check";
import { describeProblems, describeTask, SYSTEM } from "./prompt";
import type { PlanRequest } from "./request";

// Always the same forty refs. The schema then never changes between requests, so
// the API can reuse the grammar it builds from it.
const REFS = Array.from({ length: MAX_CANDIDATES }, (_, i) => `c${String(i + 1).padStart(2, "0")}`);

const planSchema = z.object({
  title: z.string(),
  summary: z.string(),
  stops: z.array(
    z.object({
      ref: z.enum(REFS),
      arrive: z.string().describe("24-hour HH:MM"),
      stay: z.number().describe("Whole minutes"),
      reason: z.string(),
    }),
  ),
});

export type ClaudePlan =
  | { ok: true; draft: Draft; checked: Checked; rounds: 1 | 2; model: string }
  | { ok: false; why: "invalid" | "refused" | "error" | "rules"; problems: Problem[] };

export type Step = { type: "step"; text: string };

/**
 * Asks Claude for a plan, checks it, and gives Claude one chance to fix what the
 * checks found. Yields progress for the page and returns the outcome.
 */
export async function* claudePlan(task: {
  request: PlanRequest;
  area: Area;
  candidates: Candidate[];
  meter: Meter;
  model: string;
  effort?: Effort;
  signal?: AbortSignal;
}): AsyncGenerator<Step, ClaudePlan> {
  const { request, area, candidates, meter, model, signal } = task;
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    { role: "user", content: describeTask(request, area, candidates) },
  ];
  let problems: Problem[] = [];

  for (const round of [1, 2] as const) {
    const reply = await meter(round === 1 ? "planner" : "planner-repair", () =>
      askClaude({
        system: SYSTEM,
        messages,
        schema: planSchema,
        effort: task.effort ?? "medium",
        model,
        signal,
      }),
    );
    if (reply.outcome === "invalid" && round === 1) {
      yield { type: "step", text: "The answer was cut short. Asking again" };
      continue;
    }
    if (reply.outcome !== "ok") return { ok: false, why: reply.outcome, problems };

    const draft = tidy(reply.data, candidates);
    const checked = checkPlan(request, candidates, draft);
    if (checked.problems.length === 0) {
      return { ok: true, draft, checked, rounds: round, model: reply.usage.model };
    }
    problems = checked.problems;
    if (round === 1) {
      yield {
        type: "step",
        text: `Checks found ${problems.length === 1 ? "a problem" : `${problems.length} problems`}. Sending it back`,
      };
      messages.push(
        { role: "assistant", content: reply.content },
        { role: "user", content: describeProblems(problems) },
      );
    }
  }
  return { ok: false, why: "rules", problems };
}

function tidy(data: z.infer<typeof planSchema>, candidates: Candidate[]): Draft {
  const nameOf = new Map(candidates.map((c) => [c.ref, c.spot.name]));
  const clean = (text: string, max: number) => {
    const named = text.replace(/\bc\d\d\b/g, (ref) => nameOf.get(ref) ?? "this stop").trim();
    return named.length > max ? `${named.slice(0, max - 1).trimEnd()}…` : named;
  };
  return {
    title: clean(data.title, 80) || "A day out",
    summary: clean(data.summary, 300),
    stops: data.stops.map((stop) => ({ ...stop, reason: clean(stop.reason, 200) })),
  };
}
