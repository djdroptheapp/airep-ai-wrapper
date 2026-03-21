import { useState } from "react";
import type { BrainstormResult, BrainstormAgentSummary } from "../api/types.ts";
import { useT } from "../hooks/useT.ts";

const AGENT_ICONS: Record<string, string> = {
  coordinator: "◎",
  research: "◉",
  logic: "◈",
  creative: "◇"
};

function AgentSummaryBlock({ agent }: { agent: BrainstormAgentSummary }) {
  const [expanded, setExpanded] = useState(false);

  function parseLines(text: string): string[] {
    return text.split("\n").filter((l) => l.trim().length > 0);
  }

  const lines = parseLines(agent.summary);

  return (
    <div className="border border-nx-border/60 rounded-xl overflow-hidden">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center gap-2.5 px-3 sm:px-3.5 py-2.5 text-left hover:bg-nx-dim/40 transition-colors"
      >
        <span className="text-nx-accent text-sm shrink-0">{AGENT_ICONS[agent.agent] ?? "○"}</span>
        <span className="text-nx-fg text-xs font-semibold flex-1 min-w-0 truncate">{agent.label}</span>
        <svg
          className={`w-3.5 h-3.5 text-nx-muted shrink-0 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {expanded && (
        <div className="px-3 sm:px-3.5 pb-3 pt-1 border-t border-nx-border/40 space-y-1.5">
          {lines.map((line, i) => {
            const isBullet = /^[-•·*]/.test(line.trim());
            const text = isBullet ? line.replace(/^[-•·*]\s*/, "") : line;
            return (
              <p key={i} className="text-nx-muted text-xs leading-relaxed">
                {isBullet && <span className="text-nx-accent/70 mr-1.5">·</span>}
                {text}
              </p>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface BrainstormMessageProps {
  result: BrainstormResult;
}

export default function BrainstormMessage({ result }: BrainstormMessageProps) {
  const t = useT();

  return (
    <div className="w-full sm:max-w-[90%] space-y-3">
      <div className="bg-nx-surface border border-nx-border rounded-2xl overflow-hidden">
        <div className="flex items-center gap-2 px-3 sm:px-4 py-2.5 border-b border-nx-border bg-nx-dim/30">
          <div className="w-1.5 h-1.5 rounded-full bg-nx-accent shrink-0" />
          <span className="text-nx-muted text-[10px] font-bold uppercase tracking-widest">
            {t("brainstorm.label")}
          </span>
        </div>

        <div className="px-3 sm:px-4 pt-3 pb-1 space-y-2">
          {result.agents.map((agent) => (
            <AgentSummaryBlock key={agent.agent} agent={agent} />
          ))}
        </div>

        <div className="mx-3 sm:mx-4 mt-2 mb-3 border border-nx-accent/20 rounded-xl bg-nx-accent/5 px-3 sm:px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-nx-accent mb-1.5">
            {t("brainstorm.synthesis")}
          </p>
          <p className="text-nx-fg text-sm leading-relaxed">{result.synthesis}</p>
        </div>

        <div className="mx-3 sm:mx-4 mb-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-nx-muted mb-2">
            {t("brainstorm.next_actions")}
          </p>
          <ol className="space-y-2">
            {result.next_actions.map((action, i) => (
              <li key={i} className="flex gap-2.5 items-start">
                <span className="shrink-0 w-4 h-4 rounded-full bg-nx-accent/15 text-nx-accent text-[10px] font-bold flex items-center justify-center mt-0.5">
                  {i + 1}
                </span>
                <span className="text-nx-fg text-sm leading-relaxed">{action}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
