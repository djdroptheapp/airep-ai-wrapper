import ModelPicker from "./ModelPicker.tsx";
import UsageBadge from "./UsageBadge.tsx";
import EntitlementBanner from "./EntitlementBanner.tsx";
import CapWarning from "./CapWarning.tsx";
import MessageList from "./MessageList.tsx";
import Composer from "./Composer.tsx";

export default function ChatScreen() {
  return (
    <div className="h-full flex flex-col bg-slate-900 text-slate-200">
      <header className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950 flex-shrink-0">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-slate-100 tracking-tight">Nexsphere</span>
          <ModelPicker />
        </div>
        <UsageBadge />
      </header>

      <EntitlementBanner />
      <CapWarning />

      <MessageList />

      <Composer />
    </div>
  );
}
