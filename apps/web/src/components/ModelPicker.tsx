import { useSessionStore } from "../store/session.ts";

export default function ModelPicker() {
  const models = useSessionStore((s) => s.models);
  const entitlement = useSessionStore((s) => s.entitlement);

  const isFree = (entitlement?.plan_id ?? "free") === "free";

  if (isFree || models.length <= 1) {
    const label = models[0]?.label ?? "Kimi K2.5";
    return (
      <span className="text-xs text-nx-muted px-2 py-1 rounded border border-nx-border">
        {label}
      </span>
    );
  }

  return (
    <select
      className="text-xs bg-nx-bg text-nx-fg border border-nx-border rounded px-2 py-1 outline-none focus:border-nx-accent cursor-pointer"
      defaultValue={models[0]?.id}
    >
      {models.map((m) => (
        <option key={m.id} value={m.id}>
          {m.label}
        </option>
      ))}
    </select>
  );
}
