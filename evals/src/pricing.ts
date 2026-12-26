/**
 * Anthropic's own published API pricing (checked December 2026) — used to estimate the
 * dollar cost of each eval run from the REAL token counts the Genie agent reports via its
 * `usage` SSE event (apps/api/src/genie/agent.ts emits this straight from the Anthropic API
 * response's own `usage` field). Never a guessed/flat per-call cost.
 *
 * Source: Anthropic's Claude Sonnet 4.5 pricing — $3.00 / 1M input tokens,
 * $15.00 / 1M output tokens (the default GENIE_MODEL). If you run the eval against a
 * different model, update these constants (or extend to a per-model table) so the dollar
 * figures stay honest.
 */
export const PRICING_USD_PER_MILLION_TOKENS = {
  input: 3.0,
  output: 15.0,
};

export function estimateCostUsd(inputTokens: number, outputTokens: number): number {
  return (
    (inputTokens / 1_000_000) * PRICING_USD_PER_MILLION_TOKENS.input +
    (outputTokens / 1_000_000) * PRICING_USD_PER_MILLION_TOKENS.output
  );
}
