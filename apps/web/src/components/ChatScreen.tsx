import TopBar from "./TopBar.tsx";
import QuotaBanner from "./QuotaBanner.tsx";
import MessageList from "./MessageList.tsx";
import Composer from "./Composer.tsx";
import SettingsPanel from "./SettingsPanel.tsx";

export default function ChatScreen() {
  return (
    <div className="flex flex-col h-full bg-nx-bg">
      <TopBar />
      <QuotaBanner />
      <div className="flex-1 flex flex-col min-h-0 max-w-3xl w-full mx-auto">
        <MessageList />
        <Composer />
      </div>
      <SettingsPanel />
    </div>
  );
}
