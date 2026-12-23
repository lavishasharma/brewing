import type { Reply, Usage } from "../claude";
import { asSystem, type Query } from "../db/index";
import { LimitError } from "../limits";

export type Purpose = "planner" | "planner-repair" | "menu";

/** Runs one model call and keeps account of it. */
export type Meter = <T>(purpose: Purpose, call: () => Promise<Reply<T>>) => Promise<Reply<T>>;

export type Cap = { purpose: Purpose; perPerson: number; siteWide: number; what: string };

/**
 * Writes the call down before it is made, so ten requests at once cannot all slip
 * past the cap. It counts as failed until `settleCall` says otherwise.
 */
export async function bookCall(
  q: Query,
  call: { userId: string; purpose: Purpose; model: string },
  cap: Cap,
): Promise<string> {
  await q("select pg_advisory_xact_lock(hashtext('ai_calls'))");
  if (call.purpose === cap.purpose) {
    const [{ mine, all }] = await q<{ mine: number; all: number }>(
      `select count(*)::int as all,
              (count(*) filter (where user_id = $1::text::uuid))::int as mine
       from ai_calls where purpose = $2 and created_at > now() - interval '1 day'`,
      [call.userId, call.purpose],
    );
    if (mine >= cap.perPerson) {
      throw new LimitError(`You have used your ${cap.perPerson} ${cap.what} for today.`);
    }
    if (all >= cap.siteWide) {
      throw new LimitError(`This demo has used all its ${cap.what} for today.`);
    }
  }
  const [{ id }] = await q<{ id: string }>(
    `insert into ai_calls (user_id, purpose, model, outcome)
     values ($1::text::uuid, $2, $3, 'error') returning id`,
    [call.userId, call.purpose, call.model],
  );
  return id;
}

export async function settleCall(q: Query, id: string, outcome: string, usage: Usage) {
  await q(
    `update ai_calls set outcome = $2, model = $3, input_tokens = $4::int, output_tokens = $5::int,
            cache_read_tokens = $6::int, cache_write_tokens = $7::int, cost_usd = $8::float8,
            latency_ms = $9::int
     where id = $1::text::uuid`,
    [
      id,
      outcome,
      usage.model,
      usage.inputTokens,
      usage.outputTokens,
      usage.cacheReadTokens,
      usage.cacheWriteTokens,
      usage.costUsd,
      usage.latencyMs,
    ],
  );
}

/** Counts calls against `cap` and records tokens, cost and time in the database. */
export function databaseMeter(userId: string, model: string, cap: Cap): Meter {
  return async (purpose, call) => {
    const id = await asSystem((q) => bookCall(q, { userId, purpose, model }, cap));
    const reply = await call();
    if (reply.outcome !== "ok") console.warn(`Claude (${purpose}) ${reply.outcome}: ${reply.detail}`);
    await asSystem((q) => settleCall(q, id, reply.outcome, reply.usage));
    return reply;
  };
}
