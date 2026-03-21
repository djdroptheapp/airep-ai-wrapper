import { create } from "zustand";
import { fetchUsage, fetchModelSettings, updateModelPref, updateLanguagePref } from "../api/client.ts";
import type { User, Entitlement, Model, ModelCatalogEntry, UsageState } from "../api/types.ts";
import { detectLanguageFromNavigator, isLanguage, type Language } from "../i18n.ts";

interface SessionState {
  token: string | null;
  user: User | null;
  entitlement: Entitlement | null;
  models: Model[];
  enabledModelIds: string[];
  modelCatalog: ModelCatalogEntry[];
  usageState: UsageState | null;
  bootstrapped: boolean;
  settingsOpen: boolean;
  language: Language;
  setSession: (data: {
    token: string;
    user: User;
    entitlement: Entitlement;
    models: Model[];
    enabledModelIds: string[];
    usageState: UsageState;
    language: Language;
  }) => void;
  setUsageState: (s: UsageState) => void;
  setEntitlement: (e: Entitlement) => void;
  openSettings: () => void;
  closeSettings: () => void;
  refreshUsage: () => Promise<void>;
  refreshModelSettings: () => Promise<void>;
  toggleModelEnabled: (modelId: string, enabled: boolean) => Promise<void>;
  setLanguage: (lang: Language) => Promise<void>;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  token: null,
  user: null,
  entitlement: null,
  models: [],
  enabledModelIds: [],
  modelCatalog: [],
  usageState: null,
  bootstrapped: false,
  settingsOpen: false,
  language: detectLanguageFromNavigator(),
  setSession: ({ token, user, entitlement, models, enabledModelIds, usageState, language }) =>
    set({ token, user, entitlement, models, enabledModelIds, usageState, bootstrapped: true, language }),
  setUsageState: (usageState) => set({ usageState }),
  setEntitlement: (entitlement) => set({ entitlement }),
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  refreshUsage: async () => {
    const token = get().token;
    if (!token) return;
    try {
      const usageState = await fetchUsage(token);
      set({ usageState });
    } catch {
      // ignore
    }
  },
  refreshModelSettings: async () => {
    const token = get().token;
    if (!token) return;
    try {
      const { catalog } = await fetchModelSettings(token);
      const enabledModelIds = catalog.filter((m) => m.enabled).map((m) => m.id);
      set({ modelCatalog: catalog, enabledModelIds });
    } catch {
      // ignore
    }
  },
  toggleModelEnabled: async (modelId: string, enabled: boolean) => {
    const token = get().token;
    if (!token) return;
    set((s) => ({
      modelCatalog: s.modelCatalog.map((m) =>
        m.id === modelId ? { ...m, enabled } : m
      ),
      enabledModelIds: enabled
        ? [...new Set([...s.enabledModelIds, modelId])]
        : s.enabledModelIds.filter((id) => id !== modelId)
    }));
    try {
      await updateModelPref(token, modelId, enabled);
    } catch {
      await get().refreshModelSettings();
    }
  },
  setLanguage: async (lang: Language) => {
    const prevLang = get().language;
    set({ language: lang });
    const token = get().token;
    if (!token) return;
    try {
      await updateLanguagePref(token, lang);
    } catch {
      set({ language: prevLang });
    }
  }
}));

export { isLanguage };
