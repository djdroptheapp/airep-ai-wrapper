import ModeSwitch from "./ModeSwitch.tsx";
import ModelPicker from "./ModelPicker.tsx";
import UsageBadge from "./UsageBadge.tsx";

export default function TopBar() {
  return (
    <header className="flex items-center justify-between px-4 h-14 border-b border-nx-border bg-nx-surface shrink-0">
      <span className="text-nx-fg font-semibold tracking-widest text-sm uppercase select-none">
        Nexphere
      </span>

      <ModeSwitch />

      <div className="flex items-center gap-3">
        <ModelPicker />
        <UsageBadge />
      </div>
    </header>
  );
}
