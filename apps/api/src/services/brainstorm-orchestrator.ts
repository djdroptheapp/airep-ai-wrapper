import type { ProviderResponse, StreamChatOptions } from "../types.js";

export type AgentName = "coordinator" | "research" | "logic" | "creative";

export interface BrainstormAgentSummary {
  agent: AgentName;
  label: string;
  summary: string;
}

export interface BrainstormOrchestrationResult {
  agents: BrainstormAgentSummary[];
  synthesis: string;
  next_actions: string[];
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalActualCostUsd: number;
  totalEstimatedCostUsd: number;
}

type AgentProgressFn = (
  agent: AgentName,
  status: "thinking" | "done",
  summary?: string
) => void;

interface ProviderLike {
  streamChat(options: StreamChatOptions): Promise<ProviderResponse>;
}

const AGENT_LABELS: Record<AgentName, string> = {
  coordinator: "協調者",
  research: "研究",
  logic: "邏輯分析",
  creative: "創意發想"
};

const MAX_SYNTHESIS_ATTEMPTS = 2;

function buildUserInputSummary(messages: Array<{ role: string; content: string }>): string {
  return messages
    .filter((m) => m.role === "user")
    .map((m) => m.content)
    .join("\n\n");
}

function coordinatorPrompt(userInput: string): string {
  return `你是腦力激盪團隊的協調者（Coordinator）。

使用者的請求：
${userInput}

你的任務：
1. 用 2-3 句話重新框架這個問題，揭露更深層的核心議題
2. 點出 2-3 個最值得探索的關鍵維度，引導後續分析

輸出繁體中文，直接輸出分析，不超過 150 字，不要前言。`;
}

function researchPrompt(userInput: string, coordinatorSummary: string): string {
  return `你是腦力激盪團隊的研究者（Research）。

使用者的請求：
${userInput}

協調者的框架：
${coordinatorSummary}

你的任務：
列出 3-4 個最相關的框架、類比、案例或見解，對解決上述問題最有幫助。
每點用一到兩句話說明，條列式輸出，繁體中文，不超過 200 字。`;
}

function logicPrompt(
  userInput: string,
  coordinatorSummary: string,
  researchSummary: string
): string {
  return `你是腦力激盪團隊的邏輯分析師（Logic）。

使用者的請求：
${userInput}

協調者的框架：
${coordinatorSummary}

研究者的見解：
${researchSummary}

你的任務：
識別 3-4 個最關鍵的取捨、限制、風險或可行性考量，過濾不切實際的方向。
條列式輸出，繁體中文，不超過 200 字。`;
}

function creativePrompt(userInput: string, coordinatorSummary: string): string {
  return `你是腦力激盪團隊的創意發想家（Creative）。

使用者的請求：
${userInput}

協調者的框架：
${coordinatorSummary}

你的任務：
突破常規，提出 5-7 個多元、具體的創意想法。可結合不相關領域、挑戰假設、採用逆向思考。
每個想法用一句話概括，要具體可操作，繁體中文，不超過 250 字。`;
}

function synthesisPrompt(
  userInput: string,
  coordinatorSummary: string,
  researchSummary: string,
  logicSummary: string,
  creativeSummary: string
): string {
  return `你是腦力激盪團隊的總結者（Synthesizer）。

使用者的請求：
${userInput}

四位分析師的輸出：

【協調者】
${coordinatorSummary}

【研究者】
${researchSummary}

【邏輯分析師】
${logicSummary}

【創意發想家】
${creativeSummary}

輸出嚴格的 JSON，格式如下（不加任何其他文字或 markdown）：
{
  "synthesis": "3-4 句話的綜合分析，整合最關鍵的洞見，指出最值得關注的突破點",
  "next_actions": ["具體行動 1", "具體行動 2", "具體行動 3"]
}

規則：
- synthesis：繁體中文完整段落，3-4 句話
- next_actions：恰好 3 個立即可執行的具體行動，繁體中文
- 只輸出 JSON，不加任何前言或說明`;
}

function parseSynthesis(raw: string): { synthesis: string; next_actions: string[] } {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const parsed = JSON.parse(cleaned) as { synthesis?: unknown; next_actions?: unknown };

  if (typeof parsed.synthesis !== "string" || !parsed.synthesis.trim()) {
    throw new Error("Missing synthesis");
  }
  if (!Array.isArray(parsed.next_actions) || parsed.next_actions.length === 0) {
    throw new Error("Missing next_actions");
  }

  return {
    synthesis: parsed.synthesis.trim(),
    next_actions: (parsed.next_actions as unknown[]).map(String)
  };
}

export async function runBrainstormOrchestration(
  provider: ProviderLike,
  modelId: string,
  conversationMessages: Array<{ role: string; content: string }>,
  onProgress: AgentProgressFn
): Promise<BrainstormOrchestrationResult> {
  const userInput = buildUserInputSummary(conversationMessages);

  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalActualCostUsd = 0;
  let totalEstimatedCostUsd = 0;

  const agents: BrainstormAgentSummary[] = [];

  async function callAgent(
    agentName: AgentName,
    systemContent: string,
    userContent: string
  ): Promise<string> {
    onProgress(agentName, "thinking");
    const result = await provider.streamChat({
      modelId,
      messages: [
        { role: "system", content: systemContent },
        { role: "user", content: userContent }
      ]
    });
    totalPromptTokens += result.promptTokens;
    totalCompletionTokens += result.completionTokens;
    totalActualCostUsd += result.actualCostUsd;
    totalEstimatedCostUsd += result.estimatedCostUsd;

    const summary = result.content.trim() || "（未能產出分析）";
    agents.push({ agent: agentName, label: AGENT_LABELS[agentName], summary });
    onProgress(agentName, "done", summary);
    return summary;
  }

  const coordinatorSummary = await callAgent(
    "coordinator",
    coordinatorPrompt(userInput),
    userInput
  );

  const researchSummary = await callAgent(
    "research",
    researchPrompt(userInput, coordinatorSummary),
    userInput
  );

  const logicSummary = await callAgent(
    "logic",
    logicPrompt(userInput, coordinatorSummary, researchSummary),
    userInput
  );

  const creativeSummary = await callAgent(
    "creative",
    creativePrompt(userInput, coordinatorSummary),
    userInput
  );

  let synthesis = "";
  let next_actions: string[] = [];

  const synthMessages: Array<{ role: string; content: string }> = [
    {
      role: "system",
      content: synthesisPrompt(
        userInput,
        coordinatorSummary,
        researchSummary,
        logicSummary,
        creativeSummary
      )
    },
    { role: "user", content: "請整合輸出。" }
  ];

  for (let attempt = 1; attempt <= MAX_SYNTHESIS_ATTEMPTS; attempt++) {
    const result = await provider.streamChat({ modelId, messages: synthMessages });
    totalPromptTokens += result.promptTokens;
    totalCompletionTokens += result.completionTokens;
    totalActualCostUsd += result.actualCostUsd;
    totalEstimatedCostUsd += result.estimatedCostUsd;

    try {
      const parsed = parseSynthesis(result.content);
      synthesis = parsed.synthesis;
      next_actions = parsed.next_actions;
      break;
    } catch {
      if (attempt >= MAX_SYNTHESIS_ATTEMPTS) {
        synthesis =
          result.content.slice(0, 400).trim() ||
          "綜合分析：各分析師已完成探索，請參考上方各節內容自行整合。";
        next_actions = ["整合各分析師的見解", "選出最具潛力的想法進行深化", "制定具體執行計畫"];
      } else {
        synthMessages.push({ role: "assistant", content: result.content });
        synthMessages.push({
          role: "user",
          content: "輸出格式不正確，請只輸出嚴格的 JSON，包含 synthesis 和 next_actions 兩個欄位。"
        });
      }
    }
  }

  return {
    agents,
    synthesis,
    next_actions,
    totalPromptTokens,
    totalCompletionTokens,
    totalActualCostUsd,
    totalEstimatedCostUsd
  };
}

export const BRAINSTORM_ORCHESTRATION_TIMEOUT_MS = 55_000;
