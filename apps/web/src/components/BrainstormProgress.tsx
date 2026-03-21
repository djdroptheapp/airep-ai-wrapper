import { useChatStore, type AgentProgressEntry } from "../store/chat.ts";
import { useT } from "../hooks/useT.ts";

const AGENT_ORDER = ["coordinator", "research", "logic", "creative"];

const AGENT_ICONS: Record<string, string> = {
  coordinator: "◎",
  research: "◉",
  logic: "◈",
  creative: "◇"
};

function AgentRow({ entry }: { entry: AgentProgressEntry }) {
  const t = useT();
  const isDone = entry.status === "done";
  return (
    <div className="flex items-center gap-2.5 py-1">
      <span
        className={`text-base leading-none shrink-0 transition-colors ${
          isDone ? "text-nx-accent" : "text-nx-muted animate-pulse"
        }`}
      >
        {AGENT_ICONS[entry.agent] ?? "○"}
      </span>
      <div className="flex-1 min-w-0 flex items-center gap-2">
        <span
          className={`text-xs font-medium truncate transition-colors ${
            isDone ? "text-nx-fg" : "text-nx-muted"
          }`}
        >
          {entry.label}
        </span>
        {!isDone && (
          <span className="text-nx-muted text-[10px] animate-pulse shrink-0">{t("brainstorm.agent.thinking")}</span>
        )}
        {isDone && (
          <span className="text-nx-accent text-[10px] shrink-0">{t("brainstorm.agent.done")}</span>
        )}
      </div>
    </div>
  );
}

export default function BrainstormProgress() {
  const agentProgress = useChatStore((s) => s.agentProgress);
  const phase = useChatStore((s) => s.phase);
  const t = useT();

  if (phase !== "streaming") return null;

  const activeAgents = agentProgress.filter((e) => AGENT_ORDER.includes(e.agent));
  const allAgentsDone = activeAgents.length === 4 && activeAgents.every((e) => e.status === "done");

  return (
    <div className="w-full sm:max-w-[85%]">
      <div className="bg-nx-surface border border-nx-border rounded-2xl px-3 sm:px-4 py-3.5 space-y-1">
        <div className="flex items-center gap-2 mb-2.5">
          <div className="w-1.5 h-1.5 rounded-full bg-nx-accent animate-pulse shrink-0" />
          <span className="text-nx-muted text-[11px] font-semibold uppercase tracking-wider">
            {allAgentsDone ? t("brainstorm.progress.synthesizing") : t("brainstorm.progress.ongoing")}
          </span>
        </div>

        {activeAgents.length === 0 ? (
          <div className="flex items-center gap-1 py-0.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="w-1.5 h-1.5 rounded-full bg-nx-muted animate-bounce"
                style={{ animationDelay: `${i * 0.15}s`, animationDuration: "0.9s" }}
              />
            ))}
          </div>
        ) : (
          AGENT_ORDER.map((agentKey) => {
            const entry = activeAgents.find((e) => e.agent === agentKey);
            if (!entry) return null;
            return <AgentRow key={agentKey} entry={entry} />;
          })
        )}
      </div>
    </div>
  );
}
