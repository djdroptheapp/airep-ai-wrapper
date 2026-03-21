import { useSessionStore } from "../store/session.ts";

export default function EntitlementBanner() {
  const entitlement = useSessionStore((s) => s.entitlement);

  if (!entitlement) return null;

  const expires = new Date(entitlement.expires_at).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });

  const isActive = entitlement.status === "active";

  return (
    <div
      className={`px-4 py-1.5 text-xs flex items-center gap-2 border-b ${
        isActive
          ? "bg-slate-900 border-slate-800 text-slate-500"
          : "bg-red-950 border-red-900 text-red-400"
      }`}
    >
      <span
        className={`inline-block w-1.5 h-1.5 rounded-full ${isActive ? "bg-green-500" : "bg-red-500"}`}
      />
      <span className="font-medium text-slate-400">{entitlement.plan_id}</span>
      <span>·</span>
      <span>{isActive ? `Renews ${expires}` : `Expired ${expires}`}</span>
    </div>
  );
}
