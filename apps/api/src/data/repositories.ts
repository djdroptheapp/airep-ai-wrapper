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
  RevenueCatEvent,
  RevenueCatWebhookEventsRepository,
  UsageEvent,
  UsageEventsRepository,
  User,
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

export function createInMemoryRepositories(store: InMemoryStore): AppRepositories {
  return {
    users: createUsersRepository(store),
    entitlements: createEntitlementsRepository(store),
    conversations: createConversationsRepository(store),
    messages: createMessagesRepository(store),
    usageEvents: createUsageEventsRepository(store),
    revenuecatWebhookEvents: createRevenueCatWebhookEventsRepository(store),
    costLedger: createCostLedgerRepository(store),
    modelPricingSnapshots: createModelPricingSnapshotsRepository(store)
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
    adminControls: []
  };
}
