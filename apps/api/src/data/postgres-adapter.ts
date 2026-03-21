import type { DatabaseRepositories } from "@airep/db";
import type {
  AppRepositories,
  Conversation,
  Entitlement,
  Message,
  RevenueCatEvent,
  UsageEvent,
  User
} from "../types.js";

function mapUserStatus(status: string): User["status"] {
  return status === "inactive" ? "inactive" : "active";
}

function mapEntitlementStatus(status: string): Entitlement["status"] {
  if (status === "inactive") {
    return "inactive";
  }
  if (status === "grace_period") {
    return "grace_period";
  }
  return "active";
}

function mapUsageStatus(status: string): UsageEvent["status"] {
  return status === "blocked" ? "blocked" : "success";
}

function mapCapState(state: string): UsageEvent["cap_state"] {
  if (state === "soft_warning") {
    return "soft_warning";
  }
  if (state === "downgraded") {
    return "downgraded";
  }
  if (state === "hard_stop") {
    return "hard_stop";
  }
  return "normal";
}

function mapRevenueCatStatus(status: string): RevenueCatEvent["status"] {
  return status === "received" ? "received" : "processed";
}

export function adaptDatabaseRepositories(
  repositories: DatabaseRepositories
): AppRepositories {
  return {
    users: {
      async getById(id) {
        const row = await repositories.users.findById(id);
        return row ? { ...row, status: mapUserStatus(row.status) } : null;
      },
      async findByInstallId(installId) {
        const row = await repositories.users.findByInstallId(installId);
        return row ? { ...row, status: mapUserStatus(row.status) } : null;
      },
      async list() {
        const rows = await repositories.users.list();
        return rows.map((row) => ({ ...row, status: mapUserStatus(row.status) }));
      },
      upsert(user) {
        return repositories.users.upsert(user);
      }
    },
    entitlements: {
      async getByUserId(userId) {
        const row = await repositories.entitlements.findByUserId(userId);
        return row ? { ...row, status: mapEntitlementStatus(row.status) } : null;
      },
      async list() {
        const rows = await repositories.entitlements.list();
        return rows.map((row) => ({ ...row, status: mapEntitlementStatus(row.status) }));
      },
      upsert(entitlement) {
        return repositories.entitlements.upsert(entitlement);
      }
    },
    conversations: {
      upsert(conversation: Conversation) {
        return repositories.conversations.upsert(conversation);
      }
    },
    messages: {
      insert(message: Message) {
        return repositories.messages.insert(message);
      }
    },
    usageEvents: {
      exists(requestId) {
        return repositories.usageEvents.exists(requestId);
      },
      async getByUserId(userId) {
        const rows = await repositories.usageEvents.findByUserId(userId);
        return rows.map((row) => ({
          ...row,
          status: mapUsageStatus(row.status),
          cap_state: mapCapState(row.cap_state)
        }));
      },
      async list() {
        const rows = await repositories.usageEvents.list();
        return rows.map((row) => ({
          ...row,
          status: mapUsageStatus(row.status),
          cap_state: mapCapState(row.cap_state)
        }));
      },
      upsert(event) {
        return repositories.usageEvents.upsert(event);
      }
    },
    revenuecatWebhookEvents: {
      exists(eventId) {
        return repositories.revenuecatWebhookEvents.exists(eventId);
      },
      async list() {
        const rows = await repositories.revenuecatWebhookEvents.list();
        return rows.map((row) => ({
          ...row,
          status: mapRevenueCatStatus(row.status)
        }));
      },
      upsert(event) {
        return repositories.revenuecatWebhookEvents.upsert(event);
      }
    },
    costLedger: {
      list() {
        return repositories.costLedger.list();
      },
      insert(entry) {
        return repositories.costLedger.insert(entry);
      }
    },
    modelPricingSnapshots: {
      getLatestByModelId(modelId) {
        return repositories.modelPricingSnapshots.findLatestByModelId(modelId);
      },
      list() {
        return repositories.modelPricingSnapshots.list();
      },
      upsert(snapshot) {
        return repositories.modelPricingSnapshots.upsert(snapshot);
      }
    }
  };
}
