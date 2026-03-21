import type {
  AppRepositories,
  Conversation,
  ConversationsRepository,
  CostLedgerEntry,
  Entitlement,
  InMemoryStore,
  Message,
  MessagesRepository,
  ModelPricingSnapshotsRepository,
  PricingSnapshot,
  ProviderBalanceSnapshot,
  ProviderBalanceSnapshotsRepository,
  ProviderTopupAttempt,
  ProviderTopupAttemptsRepository,
  ProviderTopupJob,
  ProviderTopupJobsRepository,
  TopupJobStatus,
  RevenueCatEvent,
  RevenueCatWebhookEventsRepository,
  UsageEvent,
  UsageEventsRepository,
  User,
  UserModelPref,
  UserModelPrefsRepository,
  UsersRepository,
  EntitlementsRepository,
  CostLedgerRepository
} from "../types.js";

function toArray<T>(values: Iterable<T>): T[] {
  return [...values];
}

function createUsersRepository(store: InMemoryStore): UsersRepository {
  return {
    async getById(id) {
      return store.users.get(id) ?? null;
    },
    async findByInstallId(installId) {
      return toArray(store.users.values()).find((user) => user.install_id === installId) ?? null;
    },
    async list() {
      return toArray(store.users.values());
    },
    async upsert(user) {
      store.users.set(user.id, user);
    },
    async updateLocale(userId, locale) {
      const user = store.users.get(userId);
      if (user) store.users.set(userId, { ...user, locale });
    }
  };
}

function createEntitlementsRepository(store: InMemoryStore): EntitlementsRepository {
  return {
    async getByUserId(userId) {
      return store.entitlements.get(userId) ?? null;
    },
    async list() {
      return toArray(store.entitlements.values());
    },
    async upsert(entitlement) {
      store.entitlements.set(entitlement.user_id, entitlement);
    }
  };
}

function createUsageEventsRepository(store: InMemoryStore): UsageEventsRepository {
  return {
    async exists(requestId) {
      return store.usageEvents.has(requestId);
    },
    async getByUserId(userId) {
      return toArray(store.usageEvents.values()).filter((event) => event.user_id === userId);
    },
    async list() {
      return toArray(store.usageEvents.values());
    },
    async upsert(event) {
      store.usageEvents.set(event.request_id, event);
    }
  };
}

function createRevenueCatWebhookEventsRepository(
  store: InMemoryStore
): RevenueCatWebhookEventsRepository {
  return {
    async exists(eventId) {
      return store.revenuecatEvents.has(eventId);
    },
    async list() {
      return toArray(store.revenuecatEvents.values());
    },
    async upsert(event) {
      store.revenuecatEvents.set(event.event_id, event);
    }
  };
}

function createCostLedgerRepository(store: InMemoryStore): CostLedgerRepository {
  return {
    async list() {
      return [...store.costLedger];
    },
    async insert(entry) {
      store.costLedger.push(entry);
    }
  };
}

function createModelPricingSnapshotsRepository(
  store: InMemoryStore
): ModelPricingSnapshotsRepository {
  return {
    async getLatestByModelId(modelId) {
      return store.pricingSnapshots.get(modelId) ?? null;
    },
    async list() {
      return toArray(store.pricingSnapshots.values());
    },
    async upsert(snapshot) {
      store.pricingSnapshots.set(snapshot.model_id, snapshot);
    }
  };
}

function createConversationsRepository(store: InMemoryStore): ConversationsRepository {
  return {
    async upsert(conversation: Conversation) {
      store.conversations.set(conversation.id, conversation);
    }
  };
}

function createMessagesRepository(store: InMemoryStore): MessagesRepository {
  return {
    async insert(message: Message) {
      store.messages.push(message);
    }
  };
}

function createUserModelPrefsRepository(store: InMemoryStore): UserModelPrefsRepository {
  return {
    async findByUserId(userId) {
      return [...store.userModelPrefs.values()].filter((p) => p.user_id === userId);
    },
    async upsert(pref: UserModelPref) {
      store.userModelPrefs.set(`${pref.user_id}:${pref.model_id}`, pref);
    }
  };
}

function createProviderBalanceSnapshotsRepository(
  store: InMemoryStore
): ProviderBalanceSnapshotsRepository {
  return {
    async insert(snapshot: ProviderBalanceSnapshot) {
      store.providerBalanceSnapshots.push(snapshot);
    },
    async findLatest(provider) {
      return (
        [...store.providerBalanceSnapshots]
          .filter((s) => s.provider === provider)
          .sort((a, b) => b.checked_at.localeCompare(a.checked_at))[0] ?? null
      );
    }
  };
}

function createProviderTopupJobsRepository(
  store: InMemoryStore
): ProviderTopupJobsRepository {
  return {
    async insert(job: ProviderTopupJob) {
      store.providerTopupJobs.push(job);
    },
    async findPendingOrProcessing(provider) {
      return (
        store.providerTopupJobs.find(
          (j) => j.provider === provider && (j.status === "pending" || j.status === "processing")
        ) ?? null
      );
    },
    async updateStatus(id, status: TopupJobStatus, completedAt, errorMessage, updatedAt) {
      const job = store.providerTopupJobs.find((j) => j.id === id);
      if (job) {
        job.status = status;
        job.completed_at = completedAt;
        job.error_message = errorMessage;
        job.updated_at = updatedAt;
      }
    },
    async list(limit) {
      return [...store.providerTopupJobs]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, limit);
    }
  };
}

function createProviderTopupAttemptsRepository(
  store: InMemoryStore
): ProviderTopupAttemptsRepository {
  return {
    async insert(attempt: ProviderTopupAttempt) {
      store.providerTopupAttempts.push(attempt);
    },
    async findByJobId(jobId) {
      return store.providerTopupAttempts.filter((a) => a.job_id === jobId);
    },
    async listRecent(limit) {
      return [...store.providerTopupAttempts]
        .sort((a, b) => b.attempted_at.localeCompare(a.attempted_at))
        .slice(0, limit);
    }
  };
}

export function createInMemoryRepositories(store: InMemoryStore): AppRepositories {
  return {
    users: createUsersRepository(store),
    entitlements: createEntitlementsRepository(store),
    conversations: createConversationsRepository(store),
    messages: createMessagesRepository(store),
    usageEvents: createUsageEventsRepository(store),
    revenuecatWebhookEvents: createRevenueCatWebhookEventsRepository(store),
    costLedger: createCostLedgerRepository(store),
    modelPricingSnapshots: createModelPricingSnapshotsRepository(store),
    userModelPrefs: createUserModelPrefsRepository(store),
    providerBalanceSnapshots: createProviderBalanceSnapshotsRepository(store),
    providerTopupJobs: createProviderTopupJobsRepository(store),
    providerTopupAttempts: createProviderTopupAttemptsRepository(store)
  };
}

export function createEmptyInMemoryStore(): InMemoryStore {
  return {
    users: new Map<string, User>(),
    entitlements: new Map<string, Entitlement>(),
    conversations: new Map(),
    messages: [],
    usageEvents: new Map<string, UsageEvent>(),
    costLedger: [],
    revenuecatEvents: new Map<string, RevenueCatEvent>(),
    pricingSnapshots: new Map<string, PricingSnapshot>(),
    featureFlags: [],
    adminControls: [],
    userModelPrefs: new Map<string, UserModelPref>(),
    providerBalanceSnapshots: [],
    providerTopupJobs: [],
    providerTopupAttempts: []
  };
}
