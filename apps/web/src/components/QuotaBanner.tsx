import { useSessionStore } from "../store/session.ts";

export default function QuotaBanner() {
  const usageState = useSessionStore((s) => s.usageState);

  if (!usageState || usageState.messages_quota === null) return null;

  const used = usageState.messages_used ?? 0;
  const quota = usageState.messages_quota;

  if (used < quota - 1) return null;

  const exhausted = used >= quota;

  return (
    <div
      className={`px-4 py-2 text-xs text-center shrink-0 ${
        exhausted
          ? "bg-red-950/60 text-red-300 border-b border-red-900/40"
          : "bg-amber-950/40 text-amber-300 border-b border-amber-900/30"
      }`}
    >
      {exhausted
        ? "本月免費額度已用完（5 則訊息）。升級方案以繼續使用。"
        : `免費額度剩餘 ${quota - used} 則訊息。`}
    </div>
  );
}
