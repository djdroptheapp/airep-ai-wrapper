import { useRef, useState, useCallback } from "react";
import { streamChat } from "../api/client.ts";
import { useSessionStore } from "../store/session.ts";
import { useChatStore } from "../store/chat.ts";

export default function Composer() {
  const [text, setText] = useState("");
  const token = useSessionStore((s) => s.token);
  const setUsageState = useSessionStore((s) => s.setUsageState);
  const usageState = useSessionStore((s) => s.usageState);

  const streaming = useChatStore((s) => s.streaming);
  const selectedModelId = useChatStore((s) => s.selectedModelId);
  const messages = useChatStore((s) => s.messages);
  const addUserMessage = useChatStore((s) => s.addUserMessage);
  const startAssistantStream = useChatStore((s) => s.startAssistantStream);
  const appendChunk = useChatStore((s) => s.appendChunk);
  const finalizeStream = useChatStore((s) => s.finalizeStream);
  const setStreamError = useChatStore((s) => s.setStreamError);

  const abortRef = useRef<AbortController | null>(null);

  const isHardStopped = usageState?.cap_state === "hard_stop";
  const canSend = text.trim().length > 0 && !streaming && !!token && !!selectedModelId && !isHardStopped;

  const send = useCallback(async () => {
    if (!canSend || !token || !selectedModelId) return;

    const content = text.trim();
    setText("");
    addUserMessage(content);

    const history = messages
      .filter((m) => !m.error && m.content)
      .map((m) => ({ role: m.role, content: m.content }));
    history.push({ role: "user", content });

    const assistantId = startAssistantStream();
    abortRef.current = new AbortController();

    await streamChat(
      token,
      selectedModelId,
      history,
      {
        onDelta: (evt) => appendChunk(assistantId, evt.content),
        onUsage: (evt) => {
          if (usageState) {
            setUsageState({
              ...usageState,
              estimated_cost_usd: usageState.estimated_cost_usd + evt.actual_cost_usd,
              usage_percent: Math.min(
                100,
                usageState.usage_percent +
                  Math.round((evt.actual_cost_usd / 10) * 100)
              )
            });
          }
        },
        onDone: () => finalizeStream(assistantId),
        onError: (err) => setStreamError(assistantId, err.message)
      },
      abortRef.current.signal
    );
  }, [canSend, token, selectedModelId, text, messages]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  return (
    <div className="border-t border-slate-800 px-4 py-3 bg-slate-950">
      <div className="flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isHardStopped ? "Usage limit reached" : "Message… (Enter to send)"}
          disabled={streaming || isHardStopped}
          rows={1}
          className="flex-1 bg-slate-800 border border-slate-700 text-slate-200 placeholder-slate-600 text-sm rounded-xl px-4 py-2.5 resize-none focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 max-h-40 overflow-y-auto"
          style={{ lineHeight: "1.5" }}
          onInput={(e) => {
            const el = e.currentTarget;
            el.style.height = "auto";
            el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
          }}
        />
        <button
          onClick={() => void send()}
          disabled={!canSend}
          className="flex-shrink-0 w-9 h-9 flex items-center justify-center bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-xl transition-colors"
        >
          {streaming ? (
            <span className="w-4 h-4 border-2 border-slate-500 border-t-slate-300 rounded-full animate-spin" />
          ) : (
            <svg className="w-4 h-4 rotate-90" fill="currentColor" viewBox="0 0 24 24">
              <path d="M2 21l21-9L2 3v7l15 2-15 2z" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}
