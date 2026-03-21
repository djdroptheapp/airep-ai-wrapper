import { useEffect, useState } from "react";
import { bootstrapSession } from "../api/client.ts";
import { useSessionStore } from "../store/session.ts";
import { useChatStore } from "../store/chat.ts";

function getOrCreateInstallId(): string {
  const KEY = "nexsphere_install_id";
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}

export function useBootstrap() {
  const setSession = useSessionStore((s) => s.setSession);
  const setModel = useChatStore((s) => s.setModel);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const installId = getOrCreateInstallId();
    bootstrapSession(installId)
      .then((data) => {
        setSession({
          token: data.access_token,
          user: data.user,
          entitlement: data.entitlements,
          models: data.allowed_models,
          usageState: data.usage_state
        });
        const first = data.allowed_models[0];
        if (first) setModel(first.id);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return { loading, error };
}
