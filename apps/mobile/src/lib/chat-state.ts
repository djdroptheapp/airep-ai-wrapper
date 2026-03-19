import type { ConversationRecord, MobileCapState, MobileModel } from "../types";

export function appendConversationTurn(
  conversations: ConversationRecord[],
  input: {
    id: string;
    modelId: string;
    prompt: string;
    response: string;
  }
): ConversationRecord[] {
  return [
    {
      id: input.id,
      modelId: input.modelId,
      messages: [
        { role: "user", content: input.prompt },
        { role: "assistant", content: input.response }
      ],
      updatedAt: "now"
    },
    ...conversations
  ];
}

export function formatUsageBadge(input: {
  usagePercent: number;
  capState: MobileCapState;
}): string {
  if (input.capState === "hard_stop") {
    return `已停用 ${input.usagePercent}%`;
  }

  if (input.capState === "downgraded") {
    return `已降級 ${input.usagePercent}%`;
  }

  if (input.capState === "soft_warning") {
    return `接近上限 ${input.usagePercent}%`;
  }

  return `本期用量 ${input.usagePercent}%`;
}

export function selectVisibleModels(
  models: MobileModel[],
  capState: MobileCapState,
  fallbackModelId: string
): MobileModel[] {
  if (capState === "downgraded" || capState === "hard_stop") {
    return models.filter((model) => model.id === fallbackModelId);
  }

  return models;
}

export function extractAssistantReply(ssePayload: string): string {
  const deltaLine = ssePayload
    .split("\n")
    .find((line) => line.startsWith('data: {"content":"'));

  if (!deltaLine) {
    return "";
  }

  try {
    const parsed = JSON.parse(deltaLine.replace("data: ", "")) as { content?: string };
    return parsed.content ?? "";
  } catch {
    return "";
  }
}
