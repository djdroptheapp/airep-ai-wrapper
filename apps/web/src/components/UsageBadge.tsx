import { useSessionStore } from "../store/session.ts";

export default function UsageBadge() {
  const usageState = useSessionStore((s) => s.usageState);

  if (!usageState) return null;

  const isFreeQuota = usageState.messages_quota !== null;

  if (isFreeQuota) {
    const used = usageState.messages_used ?? 0;
    const quota = usageState.messages_quota ?? 5;
    const exhausted = used >= quota;
    const nearLimit = used >= quota - 1;

    return (
      <div
        className={`flex items-center gap-1 text-xs px-2 py-1 rounded border ${
          exhausted
            ? "text-red-400 border-red-800/60"
            : nearLimit
              ? "text-amber-400 border-amber-800/60"
              : "text-nx-muted border-nx-border"
        }`}
      >
        <span>{used}</span>
        <span className="opacity-40">/</span>
        <span>{quota}</span>
      </div>
    );
  }

  const pct = usageState.usage_percent;
  const cost = usageState.estimated_cost_usd.toFixed(4);

  const color =
    pct >= 100
      ? "text-red-400 border-red-800/60"
      : pct >= 85
        ? "text-amber-400 border-amber-800/60"
        : pct >= 60
          ? "text-yellow-400 border-yellow-800/60"
          : "text-nx-muted border-nx-border";

  return (
    <div className={`flex items-center gap-1.5 text-xs border rounded px-2 py-1 ${color}`}>
      <span>${cost}</span>
      <span className="opacity-30">·</span>
      <span>{pct}%</span>
    </div>
  );
}
