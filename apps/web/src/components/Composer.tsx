import { useRef, useState } from "react";
import { useChatStore } from "../store/chat.ts";
import { useSessionStore } from "../store/session.ts";
import { useT } from "../hooks/useT.ts";

function ModelSelector() {
  const selectedModelId = useChatStore((s) => s.selectedModelId);
  const setSelectedModelId = useChatStore((s) => s.setSelectedModelId);
  const models = useSessionStore((s) => s.models);
  const enabledModelIds = useSessionStore((s) => s.enabledModelIds);
  const entitlement = useSessionStore((s) => s.entitlement);
  const t = useT();
  const [open, setOpen] = useState(false);

  const isFree = (entitlement?.plan_id ?? "free") === "free";
  if (isFree) return null;

  const availableModels = models.filter((m) => enabledModelIds.includes(m.id));
  if (availableModels.length <= 1) return null;

  const currentId =
    selectedModelId && enabledModelIds.includes(selectedModelId)
      ? selectedModelId
      : availableModels[0]?.id ?? null;
  const currentModel = availableModels.find((m) => m.id === currentId);

  function handleSelect(id: string) {
    setSelectedModelId(id);
    setOpen(false);
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-nx-bg border border-nx-border text-nx-muted hover:text-nx-fg hover:border-nx-accent/60 transition-colors text-xs min-h-[32px]"
      >
        <span className="max-w-[120px] truncate">{currentModel?.label ?? t("model.select")}</span>
        <svg
          className={`w-3 h-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute bottom-full mb-1.5 left-0 z-20 bg-nx-surface border border-nx-border rounded-xl shadow-lg overflow-hidden min-w-[180px] max-w-[260px]">
          {availableModels.map((m) => (
            <button
              key={m.id}
              onClick={() => handleSelect(m.id)}
              className={`w-full text-left px-3 py-2.5 text-xs transition-colors ${
                m.id === currentId
                  ? "bg-nx-accent/20 text-nx-fg"
                  : "text-nx-muted hover:bg-nx-dim hover:text-nx-fg"
              }`}
            >
              <div className="font-medium">{m.label}</div>
              {m.description && (
                <div className="text-[10px] mt-0.5 opacity-70 leading-relaxed">{m.description}</div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Composer() {
  const phase = useChatStore((s) => s.phase);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const t = useT();

  const usageState = useSessionStore((s) => s.usageState);
  const isFreeQuota =
    usageState?.messages_quota !== null && usageState?.messages_quota !== undefined;
  const quotaExhausted =
    isFreeQuota && (usageState?.messages_used ?? 0) >= (usageState?.messages_quota ?? 5);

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
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  const placeholder = quotaExhausted
    ? t("composer.placeholder.quota_exhausted")
    : phase === "streaming"
      ? t("composer.placeholder.thinking")
      : t("composer.placeholder");

  return (
    <div className="shrink-0 border-t border-nx-border bg-nx-surface px-3 sm:px-4 pt-3 pb-3">
      <div className="flex items-end gap-2.5 max-w-3xl mx-auto">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          disabled={isDisabled}
          placeholder={placeholder}
          className="flex-1 resize-none bg-nx-bg text-nx-fg text-sm placeholder-nx-muted border border-nx-border rounded-xl px-3.5 py-2.5 outline-none focus:border-nx-accent transition-colors leading-relaxed disabled:opacity-40 disabled:cursor-not-allowed min-h-[44px]"
        />

        <button
          onClick={submit}
          disabled={!canSend}
          className="shrink-0 w-10 h-10 rounded-xl bg-nx-accent text-white flex items-center justify-center transition-opacity disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90 active:scale-95"
          aria-label={t("composer.send")}
        >
          {phase === "streaming" ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <svg
              className="w-4 h-4 translate-x-px -translate-y-px"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19V5m-7 7l7-7 7 7" />
            </svg>
          )}
        </button>
      </div>

      <div className="flex items-center gap-2 flex-wrap max-w-3xl mx-auto mt-2">
        <button
          disabled
          title={t("badge.coming_soon")}
          className="flex items-center gap-1 text-nx-muted/40 text-xs cursor-not-allowed min-h-[28px]"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
            />
          </svg>
          <span>{t("composer.attachment")}</span>
        </button>

        <ModelSelector />
      </div>
    </div>
  );
}
