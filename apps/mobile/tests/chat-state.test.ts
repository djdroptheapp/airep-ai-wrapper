import { describe, expect, it } from "vitest";
import {
  appendConversationTurn,
  extractAssistantReply,
  formatUsageBadge,
  selectVisibleModels
} from "../src/lib/chat-state";

describe("chat state helpers", () => {
  it("adds a new conversation turn with user and assistant messages", () => {
    const result = appendConversationTurn([], {
      id: "conv-1",
      modelId: "nano-basic",
      prompt: "hello",
      response: "hi"
    });

    expect(result).toEqual([
      {
        id: "conv-1",
        messages: [
          { role: "user", content: "hello" },
          { role: "assistant", content: "hi" }
        ],
        modelId: "nano-basic",
        updatedAt: "now"
      }
    ]);
  });

  it("returns a strong warning badge when user is downgraded", () => {
    expect(
      formatUsageBadge({
        usagePercent: 86,
        capState: "downgraded"
      })
    ).toBe("已降級 86%");
  });

  it("hides premium models after downgrade", () => {
    const result = selectVisibleModels(
      [
        { id: "nano-basic", tier: "default", label: "Nano Basic" },
        { id: "nano-plus", tier: "premium", label: "Nano Plus" }
      ],
      "downgraded",
      "nano-basic"
    );

    expect(result).toEqual([{ id: "nano-basic", tier: "default", label: "Nano Basic" }]);
  });

  it("extracts assistant content from the backend sse payload", () => {
    const sse = [
      "event: delta",
      'data: {"content":"hello from nano-plus"}',
      "",
      "event: usage",
      'data: {"actual_cost_usd":0.15}',
      "",
      "event: done",
      'data: {"request_id":"idem-1"}'
    ].join("\n");

    expect(extractAssistantReply(sse)).toBe("hello from nano-plus");
  });
});
