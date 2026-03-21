import { create } from "zustand";

export interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
  error?: string;
}

interface ChatState {
  messages: ChatEntry[];
  streaming: boolean;
  selectedModelId: string | null;
  setModel: (id: string) => void;
  addUserMessage: (content: string) => string;
  startAssistantStream: () => string;
  appendChunk: (id: string, chunk: string) => void;
  finalizeStream: (id: string) => void;
  setStreamError: (id: string, err: string) => void;
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  streaming: false,
  selectedModelId: null,

  setModel: (id) => set({ selectedModelId: id }),

  addUserMessage: (content) => {
    const id = crypto.randomUUID();
    set((s) => ({ messages: [...s.messages, { id, role: "user", content }] }));
    return id;
  },

  startAssistantStream: () => {
    const id = crypto.randomUUID();
    set((s) => ({
      messages: [...s.messages, { id, role: "assistant", content: "", streaming: true }],
      streaming: true
    }));
    return id;
  },

  appendChunk: (id, chunk) =>
    set((s) => ({
      messages: s.messages.map((m) => (m.id === id ? { ...m, content: m.content + chunk } : m))
    })),

  finalizeStream: (id) =>
    set((s) => ({
      messages: s.messages.map((m) => (m.id === id ? { ...m, streaming: false } : m)),
      streaming: false
    })),

  setStreamError: (id, err) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === id ? { ...m, streaming: false, error: err } : m
      ),
      streaming: false
    }))
}));
