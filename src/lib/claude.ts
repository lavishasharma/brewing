import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/** Off unless AI_FEATURES=on, so a key that happens to be set never spends money by accident. */
export const aiEnabled = () => process.env.AI_FEATURES === "on";

export const claudeModel = () => process.env.CLAUDE_MODEL || "claude-opus-5-6";

/** US dollars per million tokens. */
const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-6": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-opus-5": { input: 5, output: 25, cacheRead: 0.5 },
  "claude-opus-4-8": { input: 5, output: 25, cacheRead: 0.5 },
  "claude-sonnet-5-6": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-sonnet-5": { input: 2, output: 10, cacheRead: 0.2 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
};
const CACHE_WRITE = 1.25;

export type Usage = {
  /** The model that answered. Differs from the one asked for after a fallback. */
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  latencyMs: number;
};

export type Reply<T> = { usage: Usage } & (
  | { outcome: "ok"; data: T; content: Anthropic.Beta.BetaContentBlock[] }
  /** `invalid`: the answer did not match the schema. Asking again can work. */
  | { outcome: "invalid" | "refused" | "error"; detail: string }
);

export function costUsd(model: string, usage: Omit<Usage, "costUsd" | "latencyMs" | "model">) {
  // An unknown model is priced like the dearest one here, never as free.
  const price = PRICES[model] ?? PRICES["claude-opus-4-8"];
  return (
    (usage.inputTokens * price.input +
      usage.cacheWriteTokens * price.input * CACHE_WRITE +
      usage.cacheReadTokens * price.cacheRead +
      usage.outputTokens * price.output) /
    1_000_000
  );
}

/**
 * One structured question to Claude. Never throws: every way it can go wrong
 * comes back as an outcome, because each caller has something else to offer.
 */
export async function askClaude<S extends z.ZodType>(ask: {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  schema: S;
  effort: Effort;
  model?: string;
  signal?: AbortSignal;
}): Promise<Reply<z.infer<S>>> {
  const model = ask.model ?? claudeModel();
  const format = betaZodOutputFormat(ask.schema);
  const started = Date.now();
  let response: Anthropic.Beta.BetaMessage;
  try {
    // Reads ANTHROPIC_API_KEY, or the sign-in kept by `ant auth login`.
    const client = new Anthropic({ timeout: 100_000, maxRetries: 1 });
    response = await client.beta.messages.create(
      {
        model,
        max_tokens: 16_000,
        system: ask.system,
        messages: ask.messages,
        output_config: { effort: ask.effort, format },
        // If a safety check stops a harmless request, let another model answer it.
        ...(model.startsWith("claude-haiku")
          ? {}
          : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
      },
      { signal: ask.signal },
    );
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? `${error.status ?? "no status"}: ` : "";
    const detail = `${status}${error instanceof Error ? error.message : String(error)}`;
    const none = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
    return {
      outcome: "error",
      detail: detail.slice(0, 300),
      usage: { model, ...none, costUsd: 0, latencyMs: Date.now() - started },
    };
  }

  const tokens = {
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
  };
  const usage: Usage = {
    model: response.model,
    ...tokens,
    costUsd: costUsd(response.model, tokens),
    latencyMs: Date.now() - started,
  };

  if (response.stop_reason === "refusal") {
    const details = response.stop_details;
    const detail = (details?.type === "refusal" && details.category) || "no category given";
    return { outcome: "refused", detail, usage };
  }
  // "schema_enforcement_failed" and "max_tokens" can carry half an answer.
  if (response.stop_reason !== "end_turn") {
    return { outcome: "invalid", detail: `stopped with ${response.stop_reason}`, usage };
  }
  const text = response.content.findLast((block) => block.type === "text")?.text ?? "";
  try {
    return { outcome: "ok", data: format.parse(text), content: response.content, usage };
  } catch (error) {
    return { outcome: "invalid", detail: (error as Error).message.slice(0, 300), usage };
  }
}
