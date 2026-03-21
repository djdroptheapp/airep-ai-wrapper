import { useEffect, useRef } from "react";
import { useChatStore } from "../store/chat.ts";
import { useT } from "../hooks/useT.ts";
import BrainstormMessage from "./BrainstormMessage.tsx";
import BrainstormProgress from "./BrainstormProgress.tsx";

function TypingDots() {
  return (
    <div className="flex items-center gap-1 px-1 py-2">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-nx-muted animate-bounce"
          style={{ animationDelay: `${i * 0.15}s`, animationDuration: "0.9s" }}
        />
      ))}
    </div>
  );
}

function parseContent(content: string): string {
  return content
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/\n/g, "<br/>");
}

export default function MessageList() {
  const messages = useChatStore((s) => s.messages);
  const streamingContent = useChatStore((s) => s.streamingContent);
  const phase = useChatStore((s) => s.phase);
  const mode = useChatStore((s) => s.mode);
  const errorMessage = useChatStore((s) => s.errorMessage);
  const errorCode = useChatStore((s) => s.errorCode);
  const bottomRef = useRef<HTMLDivElement>(null);
  const t = useT();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent, phase]);

  const isEmpty = messages.length === 0 && phase === "idle";

  if (isEmpty) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 select-none">
        <p className="text-nx-muted text-sm text-center leading-relaxed max-w-xs">
          {mode === "brainstorm" ? t("empty.brainstorm") : t("empty.chat")}
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 sm:py-6 space-y-4 sm:space-y-6">
      {messages.map((msg, i) => (
        <div
          key={i}
          className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
        >
          {msg.role === "user" ? (
            <div className="max-w-[85%] sm:max-w-[80%] bg-nx-accent/20 border border-nx-accent/30 text-nx-fg rounded-2xl rounded-tr-sm px-3.5 sm:px-4 py-3 text-sm leading-relaxed">
              {msg.content}
            </div>
          ) : msg.brainstormResult ? (
            <BrainstormMessage result={msg.brainstormResult} />
          ) : (
            <div
              className="max-w-[90%] sm:max-w-[85%] text-nx-fg text-sm leading-relaxed"
              dangerouslySetInnerHTML={{ __html: parseContent(msg.content) }}
            />
          )}
        </div>
      ))}

      {phase === "streaming" && (
        <div className="flex justify-start">
          {mode === "brainstorm" ? (
            <BrainstormProgress />
          ) : streamingContent ? (
            <div
              className="max-w-[90%] sm:max-w-[85%] text-nx-fg text-sm leading-relaxed"
              dangerouslySetInnerHTML={{ __html: parseContent(streamingContent) }}
            />
          ) : (
            <TypingDots />
          )}
        </div>
      )}

      {phase === "error" && (
        <div className="flex justify-start">
          <div className="max-w-[90%] sm:max-w-[85%] text-red-400 text-sm bg-red-950/40 border border-red-900/40 rounded-xl px-3.5 sm:px-4 py-3">
            {errorCode === "quota_exceeded"
              ? t("error.quota_exceeded")
              : errorMessage ?? t("error.unknown")}
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
