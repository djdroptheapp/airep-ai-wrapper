import { create } from "zustand";
import { fetchUsage, fetchModelSettings, updateModelPref, updateLanguagePref } from "../api/client.ts";
import type { User, Entitlement, Model, ModelCatalogEntry, UsageState } from "../api/types.ts";
import { detectLanguageFromNavigator, isLanguage, type Language } from "../i18n.ts";

const LANGUAGE_PREF_KEY = "nexphere.language";

function getStoredLanguage(): Language | null {
  try {
    const value = window.localStorage.getItem(LANGUAGE_PREF_KEY);
    return value && isLanguage(value) ? value : null;
  } catch {
    return null;
  }
}

function persistLanguage(lang: Language) {
  try {
    window.localStorage.setItem(LANGUAGE_PREF_KEY, lang);
  } catch {
    // ignore
  }
}

function inferModelGroup(model: Model): string {
  const text = `${model.label} ${model.description ?? ""} ${model.id}`.toLowerCase();
  if (text.includes("vision") || text.includes("image") || text.includes("vl")) return "影像 / 多模態";
  if (text.includes("coder") || text.includes("code") || text.includes("claude") || text.includes("gpt") && text.includes("codex")) return "程式 / 技術";
  if (text.includes("reason") || text.includes("think") || text.includes("r1") || text.includes("opus") || text.includes("pro")) return "深度思考";
  return "日常對話";
}

function buildFallbackCatalog(models: Model[], enabledModelIds: string[], entitlement: Entitlement | null): ModelCatalogEntry[] {
  const isPaid = (entitlement?.plan_id ?? "free") !== "free";
  return models.map((model) => ({
    id: model.id,
    label: model.label,
    description: model.description,
    group: inferModelGroup(model),
    allowed: true,
    enabled: enabledModelIds.includes(model.id),
    min_plan: isPaid ? "paid" : "free",
    availability: "active"
  }));
}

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
  language: getStoredLanguage() ?? detectLanguageFromNavigator(),
  setSession: ({ token, user, entitlement, models, enabledModelIds, usageState, language }) => {
    const resolvedLanguage = getStoredLanguage() ?? language;
    set({ token, user, entitlement, models, enabledModelIds, usageState, bootstrapped: true, language: resolvedLanguage });
  },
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
      const { models, enabledModelIds, entitlement } = get();
      set({ modelCatalog: buildFallbackCatalog(models, enabledModelIds, entitlement) });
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
      const { models, enabledModelIds, entitlement } = get();
      set({ modelCatalog: buildFallbackCatalog(models, enabledModelIds, entitlement) });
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
      const { modelCatalog, models, enabledModelIds, entitlement } = get();
      set({ modelCatalog: modelCatalog.length > 0 ? modelCatalog : buildFallbackCatalog(models, enabledModelIds, entitlement) });
    }
  },
  setLanguage: async (lang: Language) => {
    persistLanguage(lang);
    set({ language: lang });
    const token = get().token;
    if (!token) return;
    try {
      await updateLanguagePref(token, lang);
    } catch {
      // backend settings endpoint may not exist in this environment; keep local preference
    }
  }
}));

export { isLanguage };

