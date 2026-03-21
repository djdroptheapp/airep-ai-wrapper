import { useSessionStore } from "../store/session.ts";
import { t, type StringKey, type Language } from "../i18n.ts";

export function useT(): (key: StringKey, vars?: Record<string, string | number>) => string {
  const language = useSessionStore((s) => s.language);
  return (key: StringKey, vars?: Record<string, string | number>) => t(language, key, vars);
}

export function useLanguage(): Language {
  return useSessionStore((s) => s.language);
}
