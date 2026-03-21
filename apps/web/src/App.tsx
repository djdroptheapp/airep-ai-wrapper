import { useBootstrap } from "./hooks/useBootstrap.ts";
import { useSessionStore } from "./store/session.ts";
import BrainstormPage from "./components/BrainstormPage.tsx";

export default function App() {
  const { loading, error } = useBootstrap();
  const bootstrapped = useSessionStore((s) => s.bootstrapped);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#09090b]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 border border-zinc-700 border-t-zinc-400 rounded-full animate-spin" />
          <p className="text-zinc-600 text-xs tracking-wider uppercase">Starting…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#09090b]">
        <div className="max-w-sm text-center px-6 space-y-4">
          <p className="text-red-400 text-sm font-medium">連線失敗</p>
          <p className="text-zinc-600 text-xs">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs rounded-lg tracking-wide transition-colors"
          >
            重試
          </button>
        </div>
      </div>
    );
  }

  if (!bootstrapped) return null;

  return <BrainstormPage />;
}
