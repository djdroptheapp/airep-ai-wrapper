import { useRef, useState } from "react";
import { useChatStore } from "../store/chat.ts";
import { useSessionStore } from "../store/session.ts";

export default function Composer() {
  const phase = useChatStore((s) => s.phase);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const usageState = useSessionStore((s) => s.usageState);
  const isFreeQuota = usageState?.messages_quota !== null && usageState?.messages_quota !== undefined;
  const quotaExhausted = isFreeQuota && (usageState?.messages_used ?? 0) >= (usageState?.messages_quota ?? 5);

  const isDisabled = phase === "streaming" || quotaExhausted;
  const canSend = value.trim().length > 0 && !isDisabled;

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSend) submit();
    }
  }

  async function submit() {
    const content = value.trim();
    if (!content) return;
    setValue("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    await sendMessage(content);
  }

  function handleInput(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setValue(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }

  return (
    <div className="shrink-0 border-t border-nx-border bg-nx-surface px-4 py-3">
      <div className="flex items-end gap-3 max-w-3xl mx-auto">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          disabled={isDisabled}
          placeholder={
            quotaExhausted
              ? "免費額度已用完"
              : phase === "streaming"
                ? "思考中…"
                : "輸入訊息（Enter 送出，Shift+Enter 換行）"
          }
          className="flex-1 resize-none bg-nx-bg text-nx-fg text-sm placeholder-nx-muted border border-nx-border rounded-xl px-4 py-2.5 outline-none focus:border-nx-accent transition-colors leading-relaxed disabled:opacity-40 disabled:cursor-not-allowed min-h-[44px]"
        />

        <button
          onClick={submit}
          disabled={!canSend}
          className="shrink-0 w-10 h-10 rounded-xl bg-nx-accent text-white flex items-center justify-center transition-opacity disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90 active:scale-95"
          aria-label="送出"
        >
          {phase === "streaming" ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <svg className="w-4 h-4 translate-x-px -translate-y-px" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19V5m-7 7l7-7 7 7" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}
