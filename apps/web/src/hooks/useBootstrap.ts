import { useEffect, useState } from "react";
import { bootstrapSession } from "../api/client.ts";
import { useSessionStore } from "../store/session.ts";
import { isLanguage, DEFAULT_LANGUAGE } from "../i18n.ts";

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
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const installId = getOrCreateInstallId();
    bootstrapSession(installId)
      .then((data) => {
        const rawLocale = data.user.locale;
        const language = isLanguage(rawLocale) ? rawLocale : DEFAULT_LANGUAGE;
        setSession({
          token: data.access_token,
          user: data.user,
          entitlement: data.entitlements,
          models: data.allowed_models,
          enabledModelIds: data.enabled_model_ids ?? data.allowed_models.map((m) => m.id),
          usageState: data.usage_state,
          language
        });
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return { loading, error };
}
