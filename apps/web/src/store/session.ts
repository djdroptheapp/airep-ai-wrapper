import { create } from "zustand";
import { fetchUsage } from "../api/client.ts";
import type { User, Entitlement, Model, UsageState } from "../api/types.ts";

interface SessionState {
  token: string | null;
  user: User | null;
  entitlement: Entitlement | null;
  models: Model[];
  usageState: UsageState | null;
  bootstrapped: boolean;
  setSession: (data: {
    token: string;
    user: User;
    entitlement: Entitlement;
    models: Model[];
    usageState: UsageState;
  }) => void;
  setUsageState: (s: UsageState) => void;
  setEntitlement: (e: Entitlement) => void;
  refreshUsage: () => Promise<void>;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  token: null,
  user: null,
  entitlement: null,
  models: [],
  usageState: null,
  bootstrapped: false,
  setSession: ({ token, user, entitlement, models, usageState }) =>
    set({ token, user, entitlement, models, usageState, bootstrapped: true }),
  setUsageState: (usageState) => set({ usageState }),
  setEntitlement: (entitlement) => set({ entitlement }),
  refreshUsage: async () => {
    const token = get().token;
    if (!token) return;
    try {
      const usageState = await fetchUsage(token);
      set({ usageState });
    } catch {
      // ignore
    }
  }
}));
