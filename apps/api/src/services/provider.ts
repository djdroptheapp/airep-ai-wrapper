import type { AppDeps, ProviderResponse } from "../types.js";

export function createProvider(): AppDeps["provider"] {
  return {
    async streamChat({ modelId }): Promise<ProviderResponse> {
      if (modelId === "nano-plus") {
        return {
          content: "hello from nano-plus",
          promptTokens: 50,
          completionTokens: 100,
          estimatedCostUsd: 0.15,
          actualCostUsd: 0.15
        };
      }

      return {
        content: "hello from nano-basic",
        promptTokens: 30,
        completionTokens: 60,
        estimatedCostUsd: 0.03,
        actualCostUsd: 0.03
      };
    }
  };
}
