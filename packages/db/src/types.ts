export interface UserRow {
  id: string;
  install_id: string;
  revenuecat_app_user_id: string;
  apple_sub: string | null;
  status: string;
  locale: string;
  timezone: string;
  created_at: string;
  deleted_at: string | null;
}

export interface EntitlementRow {
  user_id: string;
  plan_id: string;
  status: string;
  will_renew: boolean;
  expires_at: string;
  grace_until: string | null;
  synced_at: string;
  rc_event_id: string | null;
  cap_override: number | null;
}

export interface UsageEventRow {
  request_id: string;
  user_id: string;
  conversation_id: string | null;
  model_id: string;
  status: string;
  prompt_tokens: number;
  completion_tokens: number;
  estimated_cost_usd: number;
  actual_cost_usd: number;
  cap_state: string;
  error_code: string | null;
  created_at: string;
}

export interface RevenueCatWebhookEventRow {
  event_id: string;
  environment: string;
  payload_hash: string;
  received_at: string;
  processed_at: string | null;
  status: string;
}

export interface CostLedgerRow {
  usage_event_id: string;
  pricing_snapshot_id: string;
  cogs_usd: number;
  billable: boolean;
  reason: string;
  currency: string;
  created_at: string;
}

export interface ModelPricingSnapshotRow {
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

export interface ConversationRow {
  id: string;
  user_id: string;
  title: string;
  default_model_id: string;
  last_message_at: string;
  deleted_at: string | null;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  user_id: string;
  role: string;
  content: string;
  model_id: string;
  request_id: string;
  prompt_tokens: number;
  completion_tokens: number;
  created_at: string;
  deleted_at: string | null;
}

export interface UsersRepository {
  findById(id: string): Promise<UserRow | null>;
  findByInstallId(installId: string): Promise<UserRow | null>;
  list(): Promise<UserRow[]>;
  upsert(user: UserRow): Promise<void>;
  updateLocale(userId: string, locale: string): Promise<void>;
}

export interface EntitlementsRepository {
  findByUserId(userId: string): Promise<EntitlementRow | null>;
  list(): Promise<EntitlementRow[]>;
  upsert(entitlement: EntitlementRow): Promise<void>;
}

export interface UsageEventsRepository {
  exists(requestId: string): Promise<boolean>;
  findByUserId(userId: string): Promise<UsageEventRow[]>;
  list(): Promise<UsageEventRow[]>;
  upsert(event: UsageEventRow): Promise<void>;
}

export interface RevenueCatWebhookEventsRepository {
  exists(eventId: string): Promise<boolean>;
  list(): Promise<RevenueCatWebhookEventRow[]>;
  upsert(event: RevenueCatWebhookEventRow): Promise<void>;
}

export interface CostLedgerRepository {
  list(): Promise<CostLedgerRow[]>;
  insert(entry: CostLedgerRow): Promise<void>;
}

export interface ModelPricingSnapshotsRepository {
  findLatestByModelId(modelId: string): Promise<ModelPricingSnapshotRow | null>;
  list(): Promise<ModelPricingSnapshotRow[]>;
  upsert(snapshot: ModelPricingSnapshotRow): Promise<void>;
}

export interface ConversationsRepository {
  upsert(conversation: ConversationRow): Promise<void>;
}

export interface MessagesRepository {
  insert(message: MessageRow): Promise<void>;
}

export interface ProviderBalanceSnapshotRow {
  id: string;
  provider: string;
  balance_usd: number;
  raw_response: string;
  checked_at: string;
}

export interface ProviderTopupJobRow {
  id: string;
  provider: string;
  status: string;
  amount_usd: number;
  trigger: string;
  trigger_meta: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  error_message: string | null;
}

export interface ProviderTopupAttemptRow {
  id: string;
  job_id: string;
  executor: string;
  status: string;
  response_json: string | null;
  error_message: string | null;
  attempted_at: string;
}

export interface UserModelPrefRow {
  user_id: string;
  model_id: string;
  enabled: boolean;
  updated_at: string;
}

export interface UserModelPrefsRepository {
  findByUserId(userId: string): Promise<UserModelPrefRow[]>;
  upsert(pref: UserModelPrefRow): Promise<void>;
}

export interface ProviderBalanceSnapshotsRepository {
  insert(snapshot: ProviderBalanceSnapshotRow): Promise<void>;
  findLatest(provider: string): Promise<ProviderBalanceSnapshotRow | null>;
}

export interface ProviderTopupJobsRepository {
  insert(job: ProviderTopupJobRow): Promise<void>;
  findPendingOrProcessing(provider: string): Promise<ProviderTopupJobRow | null>;
  updateStatus(
    id: string,
    status: string,
    completedAt: string | null,
    errorMessage: string | null,
    updatedAt: string
  ): Promise<void>;
  list(limit: number): Promise<ProviderTopupJobRow[]>;
}

export interface ProviderTopupAttemptsRepository {
  insert(attempt: ProviderTopupAttemptRow): Promise<void>;
  findByJobId(jobId: string): Promise<ProviderTopupAttemptRow[]>;
  listRecent(limit: number): Promise<ProviderTopupAttemptRow[]>;
}

export interface DatabaseRepositories {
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
