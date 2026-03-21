import { describe, expect, it, vi } from "vitest";
import { createRuntimeDeps } from "../src/runtime.js";
import type { DatabaseRepositories } from "@airep/db";

function createFakeDatabaseRepositories(): DatabaseRepositories {
  return {
    users: {
      async findById(id) {
        return {
          id,
          install_id: "install-1",
          revenuecat_app_user_id: "rc_install-1",
          apple_sub: null,
          status: "active",
          locale: "zh-TW",
          timezone: "Asia/Taipei",
          created_at: new Date().toISOString(),
          deleted_at: null
        };
      },
      async findByInstallId(installId) {
        return {
          id: "user-1",
          install_id: installId,
          revenuecat_app_user_id: "rc_install-1",
          apple_sub: null,
          status: "active",
          locale: "zh-TW",
          timezone: "Asia/Taipei",
          created_at: new Date().toISOString(),
          deleted_at: null
        };
      },
      async list() {
        return [];
      },
      async upsert() {},
    async updateLocale() {},
    },
    entitlements: {
      async findByUserId() {
        return null;
      },
      async list() {
        return [];
      },
      async upsert() {}
    },
    conversations: {
      async upsert() {}
    },
    messages: {
      async insert() {}
    },
    userModelPrefs: {
      async findByUserId() { return []; },
      async upsert() {}
    },
    providerBalanceSnapshots: {
      async insert() {},
      async findLatest() { return null; }
    },
    providerTopupJobs: {
      async insert() {},
      async findPendingOrProcessing() { return null; },
      async updateStatus() {},
      async list() { return []; }
    },
    providerTopupAttempts: {
      async insert() {},
      async findByJobId() { return []; },
      async listRecent() { return []; }
    },
    usageEvents: {
      async exists() {
        return false;
      },
      async findByUserId() {
        return [];
      },
      async list() {
        return [];
      },
      async upsert() {}
    },
    revenuecatWebhookEvents: {
      async exists() {
        return false;
      },
      async list() {
        return [];
      },
      async upsert() {}
    },
    costLedger: {
      async list() {
        return [];
      },
      async insert() {}
    },
    modelPricingSnapshots: {
      async findLatestByModelId() {
        return null;
      },
      async list() {
        return [];
      },
      async upsert() {}
    }
  };
}

describe("runtime deps", () => {
  it("uses postgres repositories when database url exists", () => {
    const fakePool = { end: vi.fn() };
    const createPgRepositories = vi.fn(() => createFakeDatabaseRepositories());

    const deps = createRuntimeDeps({
      env: {
        DATABASE_URL: "postgres://example"
      },
      createPool: () => fakePool,
      createPgRepositories
    });

    expect(createPgRepositories).toHaveBeenCalledWith(fakePool);
    expect(deps.mode).toBe("postgres");
    expect(deps.repositories.users.getById).toBeTypeOf("function");
    expect(deps.store.messages).toEqual([]);
  });

  it("falls back to in-memory repositories when database url is missing", () => {
    const createPgRepositories = vi.fn(() => createFakeDatabaseRepositories());

    const deps = createRuntimeDeps({
      env: {},
      createPool: vi.fn(),
      createPgRepositories
    });

    expect(createPgRepositories).not.toHaveBeenCalled();
    expect(deps.mode).toBe("memory");
  });
});
