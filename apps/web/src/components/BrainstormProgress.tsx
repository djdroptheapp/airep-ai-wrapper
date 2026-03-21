import { useChatStore, type AgentProgressEntry } from "../store/chat.ts";

const AGENT_ORDER = ["coordinator", "research", "logic", "creative"];

const AGENT_ICONS: Record<string, string> = {
  coordinator: "◎",
  research: "◉",
  logic: "◈",
  creative: "◇"
};

function AgentRow({ entry }: { entry: AgentProgressEntry }) {
  const isDone = entry.status === "done";
  return (
    <div className="flex items-center gap-2.5 py-1">
      <span
        className={`text-base leading-none transition-colors ${
          isDone ? "text-nx-accent" : "text-nx-muted animate-pulse"
        }`}
      >
        {AGENT_ICONS[entry.agent] ?? "○"}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-medium transition-colors ${
              isDone ? "text-nx-fg" : "text-nx-muted"
            }`}
          >
            {entry.label}
          </span>
          {!isDone && (
            <span className="text-nx-muted text-[10px] animate-pulse">思考中…</span>
          )}
          {isDone && (
            <span className="text-nx-accent text-[10px]">完成</span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function BrainstormProgress() {
  const agentProgress = useChatStore((s) => s.agentProgress);
  const phase = useChatStore((s) => s.phase);

  if (phase !== "streaming") return null;

  const activeAgents = agentProgress.filter((e) => AGENT_ORDER.includes(e.agent));
  const allAgentsDone = activeAgents.length === 4 && activeAgents.every((e) => e.status === "done");

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] w-full">
        <div className="bg-nx-surface border border-nx-border rounded-2xl px-4 py-3.5 space-y-1">
          <div className="flex items-center gap-2 mb-2.5">
            <div className="w-1.5 h-1.5 rounded-full bg-nx-accent animate-pulse" />
            <span className="text-nx-muted text-[11px] font-semibold uppercase tracking-wider">
              {allAgentsDone ? "整合分析中…" : "腦力激盪進行中"}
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
    </div>
  );
}
