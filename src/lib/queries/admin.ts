import type { Query } from "../db/index";

export type AiUsage = {
  purpose: string;
  model: string;
  calls: number;
  ok: number;
  costUsd: number;
  averageMs: number;
  averageTokens: number;
};

/** Needs full access: visitors, admins included, cannot read ai_calls directly. */
export function aiUsage(q: Query, days: number): Promise<AiUsage[]> {
  return q<AiUsage>(
    `select purpose, model, count(*)::int as calls,
            (count(*) filter (where outcome = 'ok'))::int as ok,
            sum(cost_usd)::float8 as "costUsd",
            round(avg(latency_ms))::int as "averageMs",
            round(avg(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens))::int
              as "averageTokens"
     from ai_calls where created_at > now() - make_interval(days => $1::int)
     group by purpose, model order by sum(cost_usd) desc`,
    [days],
  );
}
