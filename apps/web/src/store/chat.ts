import { create } from "zustand";
import { streamChat } from "../api/client.ts";
import { useSessionStore } from "./session.ts";
import type { ChatMessage } from "../api/types.ts";

export type ChatMode = "chat" | "brainstorm";
export type ChatPhase = "idle" | "streaming" | "error";

interface ChatState {
  messages: ChatMessage[];
  streamingContent: string;
  phase: ChatPhase;
  mode: ChatMode;
  conversationId: string | null;
  selectedModelId: string | null;
  errorCode: string | null;
  errorMessage: string | null;

  setMode: (mode: ChatMode) => void;
  setSelectedModelId: (id: string) => void;
  sendMessage: (content: string) => Promise<void>;
  reset: () => void;
}

const FREE_MODEL = "kimi-k2.5:cloud";

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  streamingContent: "",
  phase: "idle",
  mode: "chat",
  conversationId: null,
  selectedModelId: null,
  errorCode: null,
  errorMessage: null,

  setMode: (mode) => {
    set({ mode, messages: [], streamingContent: "", phase: "idle", conversationId: null, errorCode: null, errorMessage: null });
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
      errorMessage: null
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
        onDone: ({ conversation_id }) => {
          const { streamingContent } = get();
          const assistantMsg: ChatMessage = { role: "assistant", content: streamingContent };
          set((s) => ({
            messages: [...s.messages, assistantMsg],
            streamingContent: "",
            phase: "idle",
            conversationId: conversation_id
          }));
        },
        onError: (err) => {
          const code = (err as Error & { code?: string }).code;
          set({
            streamingContent: "",
            phase: "error",
            errorCode: code ?? "unknown",
            errorMessage: err.message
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
      errorMessage: null
    });
  }
}));
