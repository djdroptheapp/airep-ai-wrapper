import { useEffect, useRef } from "react";
import { useSessionStore } from "../store/session.ts";
import { useT } from "../hooks/useT.ts";
import { SUPPORTED_LANGUAGES, type Language } from "../i18n.ts";
import type { ModelCatalogEntry } from "../api/types.ts";

function groupBy<T>(arr: T[], key: (item: T) => string): Record<string, T[]> {
  return arr.reduce<Record<string, T[]>>((acc, item) => {
    const k = key(item);
    if (!acc[k]) acc[k] = [];
    acc[k].push(item);
    return acc;
  }, {});
}

function ModelRow({ model }: { model: ModelCatalogEntry }) {
  const toggleModelEnabled = useSessionStore((s) => s.toggleModelEnabled);
  const entitlement = useSessionStore((s) => s.entitlement);
  const t = useT();
  const isPaid = (entitlement?.plan_id ?? "free") !== "free";

  const isLocked = !model.allowed || model.availability === "disabled";
  const isComingSoon = model.availability === "disabled";

  function handleToggle() {
    if (isLocked) return;
    toggleModelEnabled(model.id, !model.enabled);
  }

  return (
    <div className="flex items-center gap-3 py-3 px-1">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-nx-fg text-sm font-medium truncate">{model.label}</span>
          {!isPaid && model.min_plan === "paid" && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-nx-dim text-nx-muted uppercase tracking-wider shrink-0">
              {t("badge.paid")}
            </span>
          )}
          {isComingSoon && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-nx-dim text-nx-muted uppercase tracking-wider shrink-0">
              {t("badge.coming_soon")}
            </span>
          )}
        </div>
        <p className="text-nx-muted text-xs mt-0.5 leading-relaxed">{model.description}</p>
      </div>

      <button
        onClick={handleToggle}
        disabled={isLocked}
        aria-label={model.enabled ? t("badge.disable") : t("badge.enable")}
        className={`shrink-0 relative w-10 h-5 rounded-full transition-colors duration-200 focus:outline-none ${
          isLocked
            ? "bg-nx-dim opacity-40 cursor-not-allowed"
            : model.enabled
              ? "bg-nx-accent cursor-pointer"
              : "bg-nx-dim cursor-pointer"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            model.enabled && !isLocked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

function LanguageSelector() {
  const language = useSessionStore((s) => s.language);
  const setLanguage = useSessionStore((s) => s.setLanguage);
  const t = useT();

  return (
    <div>
      <h3 className="text-nx-muted text-xs font-medium uppercase tracking-wider mb-3">
        {t("settings.language.section")}
      </h3>
      <div className="space-y-1">
        {SUPPORTED_LANGUAGES.map((lang) => {
          const isActive = language === lang.code;
          return (
            <button
              key={lang.code}
              onClick={() => void setLanguage(lang.code as Language)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm transition-colors ${
                isActive
                  ? "bg-nx-accent/20 border border-nx-accent/40 text-nx-fg"
                  : "text-nx-muted hover:bg-nx-dim/60 hover:text-nx-fg border border-transparent"
              }`}
            >
              <span className="font-medium">{lang.nativeLabel}</span>
              {isActive && (
                <svg className="w-4 h-4 text-nx-accent shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function SettingsPanel() {
  const settingsOpen = useSessionStore((s) => s.settingsOpen);
  const closeSettings = useSessionStore((s) => s.closeSettings);
  const modelCatalog = useSessionStore((s) => s.modelCatalog);
  const refreshModelSettings = useSessionStore((s) => s.refreshModelSettings);
  const t = useT();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (settingsOpen) {
      void refreshModelSettings();
    }
  }, [settingsOpen]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && settingsOpen) closeSettings();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [settingsOpen, closeSettings]);

  if (!settingsOpen) return null;

  const grouped = groupBy(modelCatalog, (m) => m.group);
  const groupOrder = ["日常對話", "深度思考", "程式 / 技術", "影像 / 多模態"];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/50"
        onClick={closeSettings}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        className="relative z-10 w-full max-w-sm bg-nx-bg border-l border-nx-border flex flex-col h-full"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-nx-border shrink-0">
          <h2 className="text-nx-fg font-semibold text-base">{t("settings.title")}</h2>
          <button
            onClick={closeSettings}
            className="text-nx-muted hover:text-nx-fg transition-colors p-1 rounded-lg"
            aria-label={t("settings.close")}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          <LanguageSelector />

          <div>
            <h3 className="text-nx-muted text-xs font-medium uppercase tracking-wider mb-3">
              {t("settings.models.section")}
            </h3>

            {modelCatalog.length === 0 ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-4 h-4 border border-nx-border border-t-nx-muted rounded-full animate-spin" />
              </div>
            ) : (
              <div className="divide-y divide-nx-border/50">
                {groupOrder.map((groupName) => {
                  const models = grouped[groupName];
                  if (!models || models.length === 0) return null;
                  return (
                    <div key={groupName} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-nx-muted text-[11px] font-semibold uppercase tracking-wider mb-1">
                        {groupName}
                      </p>
                      <div className="divide-y divide-nx-border/30">
                        {models.map((m) => (
                          <ModelRow key={m.id} model={m} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-nx-border shrink-0">
          <p className="text-nx-muted text-xs text-center">{t("settings.models.hint")}</p>
        </div>
      </div>
    </div>
  );
}
