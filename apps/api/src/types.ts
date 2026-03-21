export type Platform = "android" | "ios";

export type UserStatus = "active" | "inactive";
export type EntitlementStatus = "active" | "inactive" | "grace_period";
export type CapState = "normal" | "soft_warning" | "downgraded" | "hard_stop";
export type ModelTier = "default" | "premium";
export type PlanTier = "free" | "paid";

export interface AppEnv {
  NODE_ENV: string;
  APP_BASE_URL: string;
  DATABASE_URL?: string;
  APP_JWT_SECRET: string;
  APP_SESSION_TTL_SECONDS: number;
  DEFAULT_MODEL_ID: string;
  DEFAULT_FALLBACK_MODEL_ID: string;
  DEFAULT_MONTHLY_COST_BUDGET_USD: number;
  SOFT_CAP_PERCENT: number;
  DOWNGRADE_CAP_PERCENT: number;
  HARD_CAP_PERCENT: number;
  ADMIN_API_KEY: string;
  REVENUECAT_WEBHOOK_SECRET: string;
  VERSION: string;
}

export interface User {
  id: string;
  install_id: string;
  revenuecat_app_user_id: string;
  apple_sub: string | null;
  status: UserStatus;
  locale: string;
  timezone: string;
  created_at: string;
  deleted_at: string | null;
}

export interface Entitlement {
  user_id: string;
  plan_id: string;
  status: EntitlementStatus;
  will_renew: boolean;
  expires_at: string;
  grace_until: string | null;
  synced_at: string;
  rc_event_id: string | null;
  cap_override: number | null;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  default_model_id: string;
  last_message_at: string;
  deleted_at: string | null;
}

export interface Message {
  id: string;
  conversation_id: string;
  user_id: string;
  role: "user" | "assistant";
  content: string;
  model_id: string;
  request_id: string;
  prompt_tokens: number;
  completion_tokens: number;
  created_at: string;
  deleted_at: string | null;
}

export interface UsageEvent {
  request_id: string;
  user_id: string;
  conversation_id: string | null;
  model_id: string;
  status: "success" | "blocked";
  prompt_tokens: number;
  completion_tokens: number;
  estimated_cost_usd: number;
  actual_cost_usd: number;
  cap_state: CapState;
  error_code: string | null;
  created_at: string;
}

export interface PricingSnapshot {
  id: string;
  provider: string;
  model_id: string;
  input_cost_per_1m: number;
  output_cost_per_1m: number;
  reasoning_cost_per_1m: number;
  effective_from: string;
  effective_to: string | null;
  fetched_at: string;
}

export interface CostLedgerEntry {
  usage_event_id: string;
  pricing_snapshot_id: string;
  cogs_usd: number;
  billable: boolean;
  reason: string;
  currency: string;
  created_at: string;
}

export interface RevenueCatEvent {
  event_id: string;
  environment: string;
  payload_hash: string;
  received_at: string;
  processed_at: string | null;
  status: "received" | "processed";
}

export interface FeatureFlag {
  flag_key: string;
  scope: "global" | "user";
  target_id: string | null;
  value_json: Record<string, unknown>;
  enabled: boolean;
  starts_at: string | null;
  ends_at: string | null;
  updated_at: string;
}

export interface AdminControl {
  control_type: "block" | "bonus_budget" | "force_downgrade";
  target_user_id: string;
  value_json: Record<string, unknown>;
  reason: string;
  created_by: string;
  expires_at: string | null;
  created_at: string;
}

export interface ModelDefinition {
  id: string;
  label: string;
  description: string;
  group: string;
  supports_stream: boolean;
  tier: ModelTier;
  availability: "active" | "disabled";
  min_plan: PlanTier;
}

export interface UserModelPref {
  user_id: string;
  model_id: string;
  enabled: boolean;
  updated_at: string;
}

export interface UserModelPrefsRepository {
  findByUserId(userId: string): Promise<UserModelPref[]>;
  upsert(pref: UserModelPref): Promise<void>;
}

export interface UsageState {
  estimated_cost_usd: number;
  usage_percent: number;
  cap_state: CapState;
  reset_at: string;
  messages_used: number | null;
  messages_quota: number | null;
}

export interface InMemoryStore {
  users: Map<string, User>;
  entitlements: Map<string, Entitlement>;
  conversations: Map<string, Conversation>;
  messages: Message[];
  usageEvents: Map<string, UsageEvent>;
  costLedger: CostLedgerEntry[];
  revenuecatEvents: Map<string, RevenueCatEvent>;
  pricingSnapshots: Map<string, PricingSnapshot>;
  featureFlags: FeatureFlag[];
  adminControls: AdminControl[];
  userModelPrefs: Map<string, UserModelPref>;
  providerBalanceSnapshots: ProviderBalanceSnapshot[];
  providerTopupJobs: ProviderTopupJob[];
  providerTopupAttempts: ProviderTopupAttempt[];
}

export interface UsersRepository {
  getById(id: string): Promise<User | null>;
  findByInstallId(installId: string): Promise<User | null>;
  list(): Promise<User[]>;
  upsert(user: User): Promise<void>;
  updateLocale(userId: string, locale: string): Promise<void>;
}

export interface EntitlementsRepository {
  getByUserId(userId: string): Promise<Entitlement | null>;
  list(): Promise<Entitlement[]>;
  upsert(entitlement: Entitlement): Promise<void>;
}

export interface UsageEventsRepository {
  exists(requestId: string): Promise<boolean>;
  getByUserId(userId: string): Promise<UsageEvent[]>;
  list(): Promise<UsageEvent[]>;
  upsert(event: UsageEvent): Promise<void>;
}

export interface RevenueCatWebhookEventsRepository {
  exists(eventId: string): Promise<boolean>;
  list(): Promise<RevenueCatEvent[]>;
  upsert(event: RevenueCatEvent): Promise<void>;
}

export interface CostLedgerRepository {
  list(): Promise<CostLedgerEntry[]>;
  insert(entry: CostLedgerEntry): Promise<void>;
}

export interface ModelPricingSnapshotsRepository {
  getLatestByModelId(modelId: string): Promise<PricingSnapshot | null>;
  list(): Promise<PricingSnapshot[]>;
  upsert(snapshot: PricingSnapshot): Promise<void>;
}

export interface ConversationsRepository {
  upsert(conversation: Conversation): Promise<void>;
}

export interface MessagesRepository {
  insert(message: Message): Promise<void>;
}

export type TopupJobStatus = "pending" | "processing" | "succeeded" | "failed";
export type TopupAttemptStatus = "pending" | "succeeded" | "failed";
export type TopupTrigger = "rc_entitlement" | "cron" | "manual";
export type TopupExecutor =
  | "stub"
  | "not_configured"
  | "nano_direct"
  | "nano_to"
  | "nano_xno_deposit";

export type TopupErrorCode =
  | "endpoint_not_found"
  | "auth_error"
  | "network_error"
  | "provider_rejected"
  | "executor_not_configured"
  | "deposit_address_not_configured"
  | "nano_wallet_not_configured"
  | "nano_send_failed"
  | "receive_nano_failed"
  | "reconciliation_failed";

export interface ProviderBalanceSnapshot {
  id: string;
  provider: string;
  balance_usd: number;
  raw_response: string;
  checked_at: string;
}

export interface ProviderTopupJob {
  id: string;
  provider: string;
  status: TopupJobStatus;
  amount_usd: number;
  trigger: TopupTrigger;
  trigger_meta: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  error_message: string | null;
}

export interface ProviderTopupAttempt {
  id: string;
  job_id: string;
  executor: TopupExecutor;
  status: TopupAttemptStatus;
  response_json: string | null;
  error_message: string | null;
  attempted_at: string;
}

export interface ProviderBalanceSnapshotsRepository {
  insert(snapshot: ProviderBalanceSnapshot): Promise<void>;
  findLatest(provider: string): Promise<ProviderBalanceSnapshot | null>;
}

export interface ProviderTopupJobsRepository {
  insert(job: ProviderTopupJob): Promise<void>;
  findPendingOrProcessing(provider: string): Promise<ProviderTopupJob | null>;
  updateStatus(
    id: string,
    status: TopupJobStatus,
    completedAt: string | null,
    errorMessage: string | null,
    updatedAt: string
  ): Promise<void>;
  list(limit: number): Promise<ProviderTopupJob[]>;
}

export interface ProviderTopupAttemptsRepository {
  insert(attempt: ProviderTopupAttempt): Promise<void>;
  findByJobId(jobId: string): Promise<ProviderTopupAttempt[]>;
  listRecent(limit: number): Promise<ProviderTopupAttempt[]>;
}

export interface AppRepositories {
  users: UsersRepository;
  entitlements: EntitlementsRepository;
  conversations: ConversationsRepository;
  messages: MessagesRepository;
  usageEvents: UsageEventsRepository;
  revenuecatWebhookEvents: RevenueCatWebhookEventsRepository;
  costLedger: CostLedgerRepository;
  modelPricingSnapshots: ModelPricingSnapshotsRepository;
  userModelPrefs: UserModelPrefsRepository;
  providerBalanceSnapshots: ProviderBalanceSnapshotsRepository;
  providerTopupJobs: ProviderTopupJobsRepository;
  providerTopupAttempts: ProviderTopupAttemptsRepository;
}

export interface ProviderResponse {
  content: string;
  promptTokens: number;
  completionTokens: number;
  actualCostUsd: number;
  estimatedCostUsd: number;
}

export interface StreamChatOptions {
  modelId: string;
  messages: Array<{ role: string; content: string }>;
  onChunk?: (chunk: string) => void;
}

export interface AppDeps {
  mode: "memory" | "postgres";
  store: InMemoryStore;
  repositories: AppRepositories;
  now: () => Date;
  models: ModelDefinition[];
  provider: {
    streamChat: (options: StreamChatOptions) => Promise<ProviderResponse>;
  };
}
