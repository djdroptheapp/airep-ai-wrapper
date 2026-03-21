import { useSessionStore } from "../store/session.ts";
import type { CapState } from "../api/types.ts";

const MESSAGES: Record<Exclude<CapState, "normal">, { text: string; className: string }> = {
  soft_warning: {
    text: "You're approaching your monthly usage limit.",
    className: "bg-yellow-950 border-yellow-800 text-yellow-300"
  },
  downgraded: {
    text: "Usage limit nearly reached — switched to basic model.",
    className: "bg-orange-950 border-orange-800 text-orange-300"
  },
  hard_stop: {
    text: "Monthly usage budget reached. Messaging is paused until next cycle.",
    className: "bg-red-950 border-red-800 text-red-300"
  }
};

export default function CapWarning() {
  const capState = useSessionStore((s) => s.usageState?.cap_state);

  if (!capState || capState === "normal") return null;

  const { text, className } = MESSAGES[capState];

  return (
    <div className={`px-4 py-2 text-xs border-b ${className}`}>
      <span className="font-medium">⚠ {text}</span>
    </div>
  );
}
