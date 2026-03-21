import { useBootstrap } from "./hooks/useBootstrap.ts";
import { useSessionStore } from "./store/session.ts";
import { useT } from "./hooks/useT.ts";
import ChatScreen from "./components/ChatScreen.tsx";

function LoadingScreen() {
  const t = useT();
  return (
    <div className="min-h-screen flex items-center justify-center bg-nx-bg">
      <div className="flex flex-col items-center gap-3">
        <div className="w-5 h-5 border border-nx-border border-t-nx-muted rounded-full animate-spin" />
        <p className="text-nx-muted text-xs tracking-wider uppercase">{t("loading")}</p>
      </div>
    </div>
  );
}

function ErrorScreen({ error }: { error: string }) {
  const t = useT();
  return (
    <div className="min-h-screen flex items-center justify-center bg-nx-bg">
      <div className="max-w-sm text-center px-6 space-y-4">
        <p className="text-red-400 text-sm font-medium">{t("error.connection")}</p>
        <p className="text-nx-muted text-xs">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="px-5 py-2 bg-nx-surface hover:bg-nx-dim text-nx-fg text-xs rounded-lg tracking-wide transition-colors border border-nx-border"
        >
          {t("error.retry")}
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const { loading, error } = useBootstrap();
  const bootstrapped = useSessionStore((s) => s.bootstrapped);

  if (loading) return <LoadingScreen />;
  if (error) return <ErrorScreen error={error} />;
  if (!bootstrapped) return null;

  return <ChatScreen />;
}
