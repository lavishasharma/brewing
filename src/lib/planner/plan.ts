import { createHash } from "node:crypto";
import { CATEGORY_INFO } from "../categories";
import { aiEnabled, claudeModel } from "../claude";
import { asSystem, asUser } from "../db/index";
import { LimitError, LIMITS } from "../limits";
import { type Cap, databaseMeter } from "../queries/ai-calls";
import { listAreas, type Spot } from "../queries/spots";
import { toClock } from "../time";
import { basicPlan } from "./basic";
import { type Candidate, loadPool, pickCandidates } from "./candidates";
import { type Checked, checkPlan, type Draft, totalSpend } from "./check";
import { claudePlan, type Step } from "./claude";
import { PROMPT_VERSION } from "./prompt";
import { type Idea, ideasThatFit } from "./relax";
import type { PlanRequest } from "./request";

export type PlanStop = {
  spot: Spot;
  /** "HH:MM" */
  arrive: string;
  leave: string;
  walk: number;
  spend: number;
  reason: string;
};

export type Plan = {
  title: string;
  summary: string;
  areaId: string;
  date: string;
  stops: PlanStop[];
  spend: number;
  longestWalk: number;
  cautions: string[];
  madeBy: { planner: "basic" } | { planner: "claude"; model: string; rounds: 1 | 2; reused: boolean };
  /** Why this came from the basic planner, when Claude was meant to do it. */
  notice?: string;
};

export type PlanEvent =
  | Step
  | { type: "plan"; plan: Plan }
  | { type: "no-fit"; text: string; ideas: Idea[] }
  | { type: "error"; text: string };

const CAP: Cap = {
  purpose: "planner",
  perPerson: LIMITS.plansPerPersonPerDay,
  siteWide: LIMITS.plansPerDay,
  what: "AI plans",
};

/**
 * Plans a day and reports progress on the way:
 * find real places, prove the request can be met, let Claude choose, check, fix.
 * `viewerId` is whoever the AI calls are counted against. Without one, or with AI
 * switched off, the basic planner does the whole job.
 */
export async function* planMyDay(
  request: PlanRequest,
  { viewerId, signal }: { viewerId: string | null; signal?: AbortSignal },
): AsyncGenerator<PlanEvent> {
  const { area, pool } = await asUser(null, async (q) => {
    const area = (await listAreas(q)).find((a) => a.id === request.areaId);
    return { area, pool: area ? await loadPool(q, area, request) : [] };
  });
  if (!area) {
    yield { type: "error", text: "Pick a neighbourhood from the list." };
    return;
  }

  const candidates = pickCandidates(pool, request, area);
  const stalls = candidates.filter((c) => c.spot.kind === "kiosk").length;
  yield {
    type: "step",
    text: `Shortlisted ${candidates.length} places that open that day${stalls ? `, ${stalls} of them festival stalls` : ""}`,
  };

  const basicDraft = basicPlan(request, candidates, area.name);
  if (!basicDraft) {
    const missing = request.wants.find((want) => !candidates.some((c) => c.spot.category === want));
    yield {
      type: "no-fit",
      text: missing
        ? `No open ${CATEGORY_INFO[missing].label.toLowerCase()} within reach of ${area.name} at that time.`
        : `No set of open places around ${area.name} fits your time, budget and walking limit together.`,
      ideas: ideasThatFit(pool, request, area),
    };
    return;
  }
  const basic: Plan = {
    ...toPlan(request, basicDraft, checkPlan(request, candidates, basicDraft)),
    madeBy: { planner: "basic" },
  };
  if (!viewerId || !aiEnabled()) {
    yield { type: "plan", plan: basic };
    return;
  }

  const model = claudeModel();
  const key = createHash("sha256")
    .update(JSON.stringify([PROMPT_VERSION, model, request]))
    .digest("hex");
  const saved = await recall(key, request, candidates);
  if (saved) {
    yield { type: "plan", plan: saved };
    return;
  }

  yield { type: "step", text: "Claude is choosing between them" };
  let notice: string;
  try {
    const meter = databaseMeter(viewerId, model, CAP);
    const result = yield* claudePlan({ request, area, candidates, meter, model, signal });
    if (result.ok) {
      await remember(key, result, candidates);
      const { rounds } = result;
      yield {
        type: "plan",
        plan: {
          ...toPlan(request, result.draft, result.checked),
          madeBy: { planner: "claude", model: result.model, rounds, reused: false },
        },
      };
      return;
    }
    notice =
      result.why === "rules"
        ? "Claude’s plan still broke a rule after one correction, so this one is from the built-in planner."
        : "Claude could not answer this time, so this one is from the built-in planner.";
  } catch (error) {
    if (!(error instanceof LimitError)) throw error;
    notice = `${error.message} This one is from the built-in planner.`;
  }
  yield { type: "plan", plan: { ...basic, notice } };
}

function toPlan(request: PlanRequest, draft: Draft, checked: Checked): Omit<Plan, "madeBy"> {
  return {
    title: draft.title,
    summary: draft.summary,
    areaId: request.areaId,
    date: request.date,
    stops: checked.stops.map(({ candidate, arrive, leave, walk, reason }) => ({
      spot: candidate.spot,
      arrive: toClock(arrive),
      leave: toClock(leave),
      walk,
      spend: candidate.spend,
      reason,
    })),
    spend: totalSpend(checked.stops),
    longestWalk: Math.max(...checked.stops.map((stop) => stop.walk)),
    cautions: checked.cautions,
  };
}

type SavedPlan = {
  model: string;
  rounds: 1 | 2;
  title: string;
  summary: string;
  stops: { spotId: string; arrive: string; stay: number; reason: string }[];
};

/** Keeps a finished plan for a day, so the same request is not paid for twice. */
async function remember(
  key: string,
  plan: { draft: Draft; model: string; rounds: 1 | 2 },
  candidates: Candidate[],
) {
  const idOf = new Map(candidates.map((c) => [c.ref, c.spot.id]));
  const { title, summary, stops } = plan.draft;
  const saved: SavedPlan = {
    model: plan.model,
    rounds: plan.rounds,
    title,
    summary,
    stops: stops.map(({ ref, ...stop }) => ({ spotId: idOf.get(ref)!, ...stop })),
  };
  await asSystem(async (q) => {
    await q("delete from plan_cache where created_at < now() - interval '1 day'");
    await q(
      `insert into plan_cache (request_key, result) values ($1, $2::text::jsonb)
       on conflict (request_key) do update set result = excluded.result, created_at = now()`,
      [key, JSON.stringify(saved)],
    );
  });
}

/** Finds an earlier answer to the same request, and checks it again: a place may have changed since. */
async function recall(
  key: string,
  request: PlanRequest,
  candidates: Candidate[],
): Promise<Plan | null> {
  const [row] = await asSystem((q) =>
    q<{ result: SavedPlan }>(
      `select result from plan_cache
       where request_key = $1 and created_at > now() - interval '1 day'`,
      [key],
    ),
  );
  if (!row) return null;
  const { model, rounds, title, summary, stops } = row.result;
  const refOf = new Map(candidates.map((c) => [c.spot.id, c.ref]));
  const draft: Draft = {
    title,
    summary,
    stops: stops.map(({ spotId, ...stop }) => ({ ref: refOf.get(spotId) ?? "gone", ...stop })),
  };
  const checked = checkPlan(request, candidates, draft);
  if (checked.problems.length > 0) return null;
  return {
    ...toPlan(request, draft, checked),
    madeBy: { planner: "claude", model, rounds, reused: true },
  };
}
