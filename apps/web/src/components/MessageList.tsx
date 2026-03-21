import { useEffect, useRef } from "react";
import { useChatStore } from "../store/chat.ts";

function Cursor() {
  return (
    <span className="inline-block w-2 h-4 ml-0.5 bg-blue-400 animate-pulse align-text-bottom" />
  );
}

export default function MessageList() {
  const messages = useChatStore((s) => s.messages);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <p className="text-slate-600 text-sm">Send a message to start.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
        >
          <div
            className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
              msg.role === "user"
                ? "bg-blue-600 text-white rounded-br-sm"
                : "bg-slate-800 text-slate-200 rounded-bl-sm"
            } ${msg.error ? "border border-red-700" : ""}`}
          >
            {msg.error ? (
              <span className="text-red-400">{msg.error}</span>
            ) : (
              <>
                {msg.content || (msg.streaming ? "" : "…")}
                {msg.streaming && <Cursor />}
              </>
            )}
          </div>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
