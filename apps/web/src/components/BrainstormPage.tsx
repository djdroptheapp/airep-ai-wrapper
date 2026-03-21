import { useState } from "react";
import { brainstorm, fetchUsage } from "../api/client.ts";
import { useSessionStore } from "../store/session.ts";
import type { BrainstormInput, BrainstormSections } from "../api/types.ts";
import InputForm from "./InputForm.tsx";
import ResultView from "./ResultView.tsx";
import UsageBadge from "./UsageBadge.tsx";
import EntitlementBanner from "./EntitlementBanner.tsx";

type Phase = "idle" | "loading" | "streaming" | "done" | "error";

interface ResultMeta {
  sections: BrainstormSections;
  costUsd: number;
  modelId: string;
}

export default function BrainstormPage() {
  const token = useSessionStore((s) => s.token);
  const usageState = useSessionStore((s) => s.usageState);
  const setUsageState = useSessionStore((s) => s.setUsageState);

  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<ResultMeta | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isRunning = phase === "loading" || phase === "streaming";

  async function handleSubmit(input: BrainstormInput) {
    if (!token) return;
    setPhase("loading");
    setResult(null);
    setErrorMsg(null);

    await brainstorm(
      token,
      input,
      {
        onHeartbeat: () => setPhase((p) => (p === "loading" ? "streaming" : p)),
        onResult: (evt) => {
          setResult({
            sections: evt.sections,
            costUsd: evt.actual_cost_usd,
            modelId: evt.model_id
          });
        },
        onDone: () => {
          setPhase("done");
          fetchUsage(token)
            .then(setUsageState)
            .catch(() => null);
        },
        onError: (err) => {
          setPhase("error");
          setErrorMsg(err.message);
        }
      }
    );
  }

  const capState = usageState?.cap_state;
  const isHardStop = capState === "hard_stop";

  return (
    <div className="min-h-screen bg-[#09090b] flex flex-col">
      <EntitlementBanner />

      <div className="flex-1 w-full max-w-2xl mx-auto px-6 py-12 pb-20">
        <header className="mb-12 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-widest uppercase text-white leading-tight">
              Brainstorming
              <br />
              with Agents
            </h1>
            <p className="mt-2 text-xs tracking-wider text-zinc-600 uppercase">
              Powered by NanoGPT
            </p>
          </div>
          <UsageBadge />
        </header>

        {capState && capState !== "normal" && (
          <div
            className={`mb-8 rounded-lg px-4 py-3 text-xs border ${
              isHardStop
                ? "bg-red-950/40 border-red-900/60 text-red-400"
                : capState === "downgraded"
                  ? "bg-orange-950/40 border-orange-900/60 text-orange-400"
                  : "bg-yellow-950/40 border-yellow-900/60 text-yellow-500"
            }`}
          >
            {isHardStop
              ? "已達本月使用上限，無法繼續生成。"
              : capState === "downgraded"
                ? "接近使用上限，已自動切換為基礎模型。"
                : "使用量接近警戒線，請留意本月預算。"}
          </div>
        )}

        <InputForm onSubmit={handleSubmit} disabled={isRunning || isHardStop} />

        {phase === "loading" && (
          <div className="mt-10 flex items-center gap-3 text-sm text-zinc-500">
            <div className="w-4 h-4 border border-zinc-700 border-t-zinc-400 rounded-full animate-spin" />
            <span>連線中…</span>
          </div>
        )}

        {phase === "streaming" && (
          <div className="mt-10 flex items-center gap-3 text-sm text-zinc-500">
            <div className="flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-500 animate-bounce [animation-delay:0ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-500 animate-bounce [animation-delay:150ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-500 animate-bounce [animation-delay:300ms]" />
            </div>
            <span>思考中…</span>
          </div>
        )}

        {phase === "error" && (
          <div className="mt-10 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-4 space-y-2">
            <p className="text-sm text-red-400 font-medium">生成失敗</p>
            {errorMsg && <p className="text-xs text-red-500/80">{errorMsg}</p>}
            <button
              onClick={() => setPhase("idle")}
              className="mt-1 text-xs text-zinc-500 hover:text-zinc-300 underline underline-offset-2 transition-colors"
            >
              重試
            </button>
          </div>
        )}

        {(phase === "done" || phase === "streaming") && result && (
          <ResultView
            sections={result.sections}
            costUsd={result.costUsd}
            modelId={result.modelId}
          />
        )}

        {phase === "done" && (
          <div className="mt-8 border-t border-zinc-800 pt-6">
            <button
              onClick={() => { setPhase("idle"); setResult(null); }}
              className="text-xs text-zinc-600 hover:text-zinc-400 tracking-wider uppercase transition-colors"
            >
              重新激盪
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
