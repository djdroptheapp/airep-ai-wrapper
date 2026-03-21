import { useBootstrap } from "./hooks/useBootstrap.ts";
import { useSessionStore } from "./store/session.ts";
import ChatScreen from "./components/ChatScreen.tsx";

export default function App() {
  const { loading, error } = useBootstrap();
  const bootstrapped = useSessionStore((s) => s.bootstrapped);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-slate-900">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-slate-600 border-t-blue-400 rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">Starting session…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center bg-slate-900">
        <div className="max-w-sm text-center px-6">
          <p className="text-red-400 font-medium mb-2">Failed to connect</p>
          <p className="text-slate-500 text-sm mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm rounded-lg transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!bootstrapped) return null;

  return <ChatScreen />;
}
