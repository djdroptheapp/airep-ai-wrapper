import { useSessionStore } from "../store/session.ts";

export default function UsageBadge() {
  const usageState = useSessionStore((s) => s.usageState);

  if (!usageState) return null;

  const pct = usageState.usage_percent;
  const cost = usageState.estimated_cost_usd.toFixed(4);

  const color =
    pct >= 100
      ? "text-red-400 border-red-800"
      : pct >= 85
        ? "text-orange-400 border-orange-800"
        : pct >= 60
          ? "text-yellow-400 border-yellow-800"
          : "text-slate-400 border-slate-700";

  return (
    <div className={`flex items-center gap-1.5 text-xs border rounded px-2 py-1 ${color}`}>
      <span>${cost}</span>
      <span className="text-slate-600">·</span>
      <span>{pct}%</span>
    </div>
  );
}
