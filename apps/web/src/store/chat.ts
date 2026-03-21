import { create } from "zustand";
import { streamChat } from "../api/client.ts";
import { useSessionStore } from "./session.ts";
import type { BrainstormResult, ChatMessage } from "../api/types.ts";

export type ChatMode = "chat" | "brainstorm";
export type ChatPhase = "idle" | "streaming" | "error";

export interface AgentProgressEntry {
  agent: string;
  label: string;
  status: "thinking" | "done";
  summary?: string;
}

interface ChatState {
  messages: ChatMessage[];
  streamingContent: string;
  phase: ChatPhase;
  mode: ChatMode;
  conversationId: string | null;
  selectedModelId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  agentProgress: AgentProgressEntry[];
  pendingBrainstormResult: BrainstormResult | null;

  setMode: (mode: ChatMode) => void;
  setSelectedModelId: (id: string) => void;
  sendMessage: (content: string) => Promise<void>;
  reset: () => void;
}

const FREE_MODEL = "kimi-k2.5:cloud";

const AGENT_LABEL_MAP: Record<string, string> = {
  coordinator: "協調者",
  research: "研究",
  logic: "邏輯分析",
  creative: "創意發想"
};

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  streamingContent: "",
  phase: "idle",
  mode: "chat",
  conversationId: null,
  selectedModelId: null,
  errorCode: null,
  errorMessage: null,
  agentProgress: [],
  pendingBrainstormResult: null,

  setMode: (mode) => {
    set({
      mode,
      messages: [],
      streamingContent: "",
      phase: "idle",
      conversationId: null,
      errorCode: null,
      errorMessage: null,
      agentProgress: [],
      pendingBrainstormResult: null
    });
  },

  setSelectedModelId: (id) => set({ selectedModelId: id }),

  sendMessage: async (content: string) => {
    const { messages, mode, conversationId, selectedModelId } = get();
    const { token, models, entitlement, enabledModelIds } = useSessionStore.getState();

    if (!token) return;

    const isFree = (entitlement?.plan_id ?? "free") === "free";

    let modelId: string;
    if (isFree) {
      modelId = FREE_MODEL;
    } else if (selectedModelId && enabledModelIds.includes(selectedModelId)) {
      modelId = selectedModelId;
    } else {
      const firstEnabled = models.find((m) => enabledModelIds.includes(m.id));
      modelId = firstEnabled?.id ?? models[0]?.id ?? FREE_MODEL;
    }

    const convId = conversationId ?? crypto.randomUUID();
    const newUserMsg: ChatMessage = { role: "user", content };
    const updatedMessages: ChatMessage[] = [...messages, newUserMsg];

    set({
      messages: updatedMessages,
      streamingContent: "",
      phase: "streaming",
      conversationId: convId,
      errorCode: null,
      errorMessage: null,
      agentProgress: [],
      pendingBrainstormResult: null
    });

    await streamChat(
      token,
      {
        conversation_id: convId,
        model_id: modelId,
        mode,
        messages: updatedMessages
      },
      {
        onChunk: (chunk) => {
          set((s) => ({ streamingContent: s.streamingContent + chunk }));
        },
        onUsage: () => {
          useSessionStore.getState().refreshUsage();
        },
        onAgentProgress: (p) => {
          set((s) => {
            const existing = s.agentProgress.findIndex((e) => e.agent === p.agent);
            const entry: AgentProgressEntry = {
              agent: p.agent,
              label: AGENT_LABEL_MAP[p.agent] ?? p.agent,
              status: p.status as "thinking" | "done",
              summary: p.summary
            };
            if (existing >= 0) {
              const updated = [...s.agentProgress];
              updated[existing] = entry;
              return { agentProgress: updated };
            }
            return { agentProgress: [...s.agentProgress, entry] };
          });
        },
        onBrainstormResult: (result) => {
          set({ pendingBrainstormResult: result });
        },
        onDone: ({ conversation_id }) => {
          const { streamingContent, pendingBrainstormResult } = get();
          const assistantMsg: ChatMessage = pendingBrainstormResult
            ? { role: "assistant", content: pendingBrainstormResult.synthesis, brainstormResult: pendingBrainstormResult }
            : { role: "assistant", content: streamingContent };
          set((s) => ({
            messages: [...s.messages, assistantMsg],
            streamingContent: "",
            phase: "idle",
            conversationId: conversation_id,
            agentProgress: [],
            pendingBrainstormResult: null
          }));
        },
        onError: (err) => {
          const code = (err as Error & { code?: string }).code;
          set({
            streamingContent: "",
            phase: "error",
            errorCode: code ?? "unknown",
            errorMessage: err.message,
            agentProgress: [],
            pendingBrainstormResult: null
          });
        }
      }
    );
  },

  reset: () => {
    set({
      messages: [],
      streamingContent: "",
      phase: "idle",
      conversationId: crypto.randomUUID(),
      errorCode: null,
      errorMessage: null,
      agentProgress: [],
      pendingBrainstormResult: null
    });
  }
}));
