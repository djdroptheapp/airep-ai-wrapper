import type { ProviderResponse, StreamChatOptions } from "../types.js";

const MODEL_MAP: Record<string, string> = {
  "nano-basic": "auto-model-basic",
  "nano-plus": "auto-model-premium"
};

function resolveNanoGptModel(modelId: string): string {
  return MODEL_MAP[modelId] ?? modelId;
}

interface NanoGptPricing {
  inputTokens?: number;
  outputTokens?: number;
  cost?: number;
  amount?: number;
  currency?: string;
}

async function callNanoGpt(
  baseUrl: string,
  apiKey: string,
  nanoModelId: string,
  messages: Array<{ role: string; content: string }>,
  onChunk?: (chunk: string) => void
): Promise<ProviderResponse> {
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: nanoModelId,
      messages,
      stream: true
    })
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`NanoGPT API error ${response.status}: ${body}`);
  }

  if (!response.body) {
    throw new Error("NanoGPT API returned no body");
  }

  const contentChunks: string[] = [];
  let promptTokens = 0;
  let completionTokens = 0;
  let actualCostUsd = 0;

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === "[DONE]") continue;

      let chunk: {
        choices?: Array<{ delta?: { content?: string }; finish_reason?: string | null }>;
        x_nanogpt_pricing?: NanoGptPricing;
      };

      try {
        chunk = JSON.parse(payload);
      } catch {
        continue;
      }

      const delta = chunk.choices?.[0]?.delta?.content;
      if (delta) {
        contentChunks.push(delta);
        onChunk?.(delta);
      }

      if (chunk.x_nanogpt_pricing) {
        const p = chunk.x_nanogpt_pricing;
        promptTokens = p.inputTokens ?? 0;
        completionTokens = p.outputTokens ?? 0;
        actualCostUsd = p.cost ?? p.amount ?? 0;
      }
    }
  }

  const content = contentChunks.join("");
  return {
    content,
    promptTokens,
    completionTokens,
    estimatedCostUsd: actualCostUsd,
    actualCostUsd
  };
}

export function createProvider(): { streamChat: (options: StreamChatOptions) => Promise<ProviderResponse> } {
  const baseUrl = process.env.NANOGPT_BASE_URL?.replace(/\/$/, "") ?? "";
  const apiKey = process.env.NANOGPT_API_KEY ?? "";

  if (!baseUrl || !apiKey) {
    console.warn("NANOGPT_BASE_URL or NANOGPT_API_KEY not set — provider will throw on use");
  }

  return {
    async streamChat(options: StreamChatOptions): Promise<ProviderResponse> {
      const nanoModelId = resolveNanoGptModel(options.modelId);
      return callNanoGpt(baseUrl, apiKey, nanoModelId, options.messages, options.onChunk);
    }
  };
}
