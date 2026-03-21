import ModeSwitch from "./ModeSwitch.tsx";
import UsageBadge from "./UsageBadge.tsx";
import { useSessionStore } from "../store/session.ts";
import { useT } from "../hooks/useT.ts";

function GearButton({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <button
      onClick={onClick}
      className="text-nx-muted hover:text-nx-fg transition-colors p-1.5 rounded-lg shrink-0"
      aria-label={t("settings.title")}
    >
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.8}
          d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.8}
          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
        />
      </svg>
    </button>
  );
}

export default function TopBar() {
  const openSettings = useSessionStore((s) => s.openSettings);

  return (
    <header className="border-b border-nx-border bg-nx-surface shrink-0">
      <div className="flex items-center justify-between px-4 h-12 sm:h-14">
        <span className="text-nx-fg font-semibold tracking-widest text-sm uppercase select-none shrink-0">
          Nexphere
        </span>

        <div className="hidden sm:flex">
          <ModeSwitch />
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <UsageBadge />
          <GearButton onClick={openSettings} />
        </div>
      </div>

      <div className="sm:hidden flex justify-center px-4 pb-2.5">
        <ModeSwitch />
      </div>
    </header>
  );
}
