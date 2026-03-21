import { useSessionStore } from "../store/session.ts";
import { useChatStore } from "../store/chat.ts";

export default function ModelPicker() {
  const models = useSessionStore((s) => s.models);
  const selectedModelId = useChatStore((s) => s.selectedModelId);
  const setModel = useChatStore((s) => s.setModel);
  const streaming = useChatStore((s) => s.streaming);

  if (models.length === 0) return null;

  return (
    <select
      value={selectedModelId ?? ""}
      onChange={(e) => setModel(e.target.value)}
      disabled={streaming}
      className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 cursor-pointer"
    >
      {models.map((m) => (
        <option key={m.id} value={m.id}>
          {m.label}
        </option>
      ))}
    </select>
  );
}
