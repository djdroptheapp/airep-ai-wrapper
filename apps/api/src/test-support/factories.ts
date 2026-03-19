import crypto from "node:crypto";
import { createEmptyInMemoryStore, createInMemoryRepositories } from "../data/repositories.js";
import { defaultModels } from "../config/models.js";
import { signSessionToken } from "../services/auth.js";
import { createProvider } from "../services/provider.js";
import type {
  AppDeps,
  AppEnv,
  Entitlement,
  InMemoryStore,
  UsageEvent,
  User
} from "../types.js";

function nowIso(): string {
  return new Date("2026-03-19T00:00:00.000Z").toISOString();
}

function createStore(): InMemoryStore {
  const store = createEmptyInMemoryStore();
  store.pricingSnapshots = new Map([
    [
      "nano-basic",
      {
        id: "price_basic",
        provider: "nanogpt",
        model_id: "nano-basic",
        input_cost_per_1m: 0.1,
        output_cost_per_1m: 0.4,
        reasoning_cost_per_1m: 0,
        effective_from: nowIso(),
        effective_to: null,
        fetched_at: nowIso()
      }
    ],
    [
      "nano-plus",
      {
        id: "price_plus",
        provider: "nanogpt",
        model_id: "nano-plus",
        input_cost_per_1m: 1,
        output_cost_per_1m: 2,
        reasoning_cost_per_1m: 0,
        effective_from: nowIso(),
        effective_to: null,
        fetched_at: nowIso()
      }
    ]
  ]);
  return store;
}

export function createTestEnv(): AppEnv {
  return {
    NODE_ENV: "test",
    APP_BASE_URL: "http://localhost:3000",
    APP_JWT_SECRET: "test-secret",
    APP_SESSION_TTL_SECONDS: 3600,
    DEFAULT_MODEL_ID: "nano-basic",
    DEFAULT_FALLBACK_MODEL_ID: "nano-basic",
    DEFAULT_MONTHLY_COST_BUDGET_USD: 10,
    SOFT_CAP_PERCENT: 60,
    DOWNGRADE_CAP_PERCENT: 85,
    HARD_CAP_PERCENT: 100,
    ADMIN_API_KEY: "admin-secret",
    REVENUECAT_WEBHOOK_SECRET: "rc-secret",
    VERSION: "test"
  };
}

export function createInMemoryDeps(): AppDeps & {
  bootstrapUser: (input: {
    installId: string;
    status: "active" | "inactive";
    costUsd?: number;
    requestCount?: number;
  }) => { accessToken: string; user: User; entitlement: Entitlement };
} {
  const store = createStore();
  const repositories = createInMemoryRepositories(store);
  const env = createTestEnv();

  const deps: AppDeps & {
    bootstrapUser: (input: {
      installId: string;
      status: "active" | "inactive";
      costUsd?: number;
      requestCount?: number;
    }) => { accessToken: string; user: User; entitlement: Entitlement };
  } = {
    mode: "memory",
    store,
    repositories,
    now: () => new Date("2026-03-19T00:00:00.000Z"),
    models: defaultModels,
    provider: createProvider(),
    bootstrapUser({ installId, status, costUsd = 0, requestCount = 0 }) {
      const user: User = {
        id: crypto.randomUUID(),
        install_id: installId,
        revenuecat_app_user_id: `rc_${installId}`,
        apple_sub: null,
        status,
        locale: "zh-TW",
        timezone: "Asia/Taipei",
        created_at: nowIso(),
        deleted_at: null
      };
      const entitlement: Entitlement = {
        user_id: user.id,
        plan_id: "pro_monthly",
        status,
        will_renew: status === "active",
        expires_at: new Date("2026-04-19T00:00:00.000Z").toISOString(),
        grace_until: null,
        synced_at: nowIso(),
        rc_event_id: null,
        cap_override: null
      };

      store.users.set(user.id, user);
      store.entitlements.set(user.id, entitlement);

      const effectiveRequestCount = costUsd > 0 && requestCount === 0 ? 1 : requestCount;

      for (let index = 0; index < effectiveRequestCount; index += 1) {
        const actualCost =
          index === effectiveRequestCount - 1
            ? Number((costUsd - (effectiveRequestCount - 1) * 0.01).toFixed(2))
            : 0.01;

        const event: UsageEvent = {
          request_id: `${installId}-${index}`,
          user_id: user.id,
          conversation_id: null,
          model_id: "nano-basic",
          status: "success",
          prompt_tokens: 10,
          completion_tokens: 10,
          estimated_cost_usd: actualCost,
          actual_cost_usd: actualCost,
          cap_state: "normal",
          error_code: null,
          created_at: nowIso()
        };
        store.usageEvents.set(event.request_id, event);
      }

      return {
        accessToken: signSessionToken(env, {
          sub: user.id,
          install_id: user.install_id
        }),
        user,
        entitlement
      };
    }
  };

  return deps;
}
