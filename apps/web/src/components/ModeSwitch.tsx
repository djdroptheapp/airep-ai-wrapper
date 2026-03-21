import { useChatStore, type ChatMode } from "../store/chat.ts";
import { useT } from "../hooks/useT.ts";

export default function ModeSwitch() {
  const mode = useChatStore((s) => s.mode);
  const setMode = useChatStore((s) => s.setMode);
  const phase = useChatStore((s) => s.phase);
  const t = useT();

  const MODES: { id: ChatMode; label: string }[] = [
    { id: "chat", label: t("mode.chat") },
    { id: "brainstorm", label: t("mode.brainstorm") }
  ];

  return (
    <div className="flex items-center gap-0.5 bg-nx-bg rounded-lg p-1 border border-nx-border">
      {MODES.map(({ id, label }) => (
        <button
          key={id}
          onClick={() => setMode(id)}
          disabled={phase === "streaming"}
          className={`
            px-3 py-1 rounded-md text-xs font-medium tracking-wide transition-all duration-150
            ${mode === id
              ? "bg-nx-accent text-nx-fg"
              : "text-nx-muted hover:text-nx-fg disabled:cursor-not-allowed"
            }
          `}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
