import type { PricingSnapshot } from "../types.js";

export const DEFAULT_PRICING_SNAPSHOTS: Record<string, Omit<PricingSnapshot, "fetched_at">> = {
  "kimi-k2.5:cloud": {
    id: "price_kimi-k2.5-cloud",
    provider: "nanogpt",
    model_id: "kimi-k2.5:cloud",
    input_cost_per_1m: 0.15,
    output_cost_per_1m: 0.60,
    reasoning_cost_per_1m: 0,
    effective_from: "2025-01-01T00:00:00.000Z",
    effective_to: null
  },
  "nano-basic": {
    id: "price_nano-basic",
    provider: "nanogpt",
    model_id: "nano-basic",
    input_cost_per_1m: 0.15,
    output_cost_per_1m: 0.60,
    reasoning_cost_per_1m: 0,
    effective_from: "2024-01-01T00:00:00.000Z",
    effective_to: null
  },
  "nano-plus": {
    id: "price_nano-plus",
    provider: "nanogpt",
    model_id: "nano-plus",
    input_cost_per_1m: 2.50,
    output_cost_per_1m: 10.00,
    reasoning_cost_per_1m: 0,
    effective_from: "2024-01-01T00:00:00.000Z",
    effective_to: null
  }
};

export function computeUsdCost(
  promptTokens: number,
  completionTokens: number,
  snapshot: Pick<PricingSnapshot, "input_cost_per_1m" | "output_cost_per_1m" | "reasoning_cost_per_1m">
): number {
  const inputCost = (promptTokens / 1_000_000) * Number(snapshot.input_cost_per_1m);
  const outputCost = (completionTokens / 1_000_000) * Number(snapshot.output_cost_per_1m);
  return Number((inputCost + outputCost).toFixed(6));
}
