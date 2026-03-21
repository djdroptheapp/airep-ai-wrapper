import { useBootstrap } from "./hooks/useBootstrap.ts";
import { useSessionStore } from "./store/session.ts";
import ChatScreen from "./components/ChatScreen.tsx";

export default function App() {
  const { loading, error } = useBootstrap();
  const bootstrapped = useSessionStore((s) => s.bootstrapped);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-nx-bg">
        <div className="flex flex-col items-center gap-3">
          <div className="w-5 h-5 border border-nx-border border-t-nx-muted rounded-full animate-spin" />
          <p className="text-nx-muted text-xs tracking-wider uppercase">連線中…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-nx-bg">
        <div className="max-w-sm text-center px-6 space-y-4">
          <p className="text-red-400 text-sm font-medium">連線失敗</p>
          <p className="text-nx-muted text-xs">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2 bg-nx-surface hover:bg-nx-dim text-nx-fg text-xs rounded-lg tracking-wide transition-colors border border-nx-border"
          >
            重試
          </button>
        </div>
      </div>
    );
  }

  if (!bootstrapped) return null;

  return <ChatScreen />;
}
