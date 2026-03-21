export interface Model {
  id: string;
  label: string;
  description: string;
  group: string;
  supports_stream: boolean;
  tier: string;
  availability: "active" | "inactive" | "disabled";
  min_plan: "free" | "paid";
}

export interface ModelCatalogEntry {
  id: string;
  label: string;
  description: string;
  group: string;
  min_plan: "free" | "paid";
  availability: "active" | "disabled";
  allowed: boolean;
  enabled: boolean;
}

export interface ModelSettingsResponse {
  catalog: ModelCatalogEntry[];
}

export type CapState = "normal" | "soft_warning" | "downgraded" | "hard_stop";

export interface UsageState {
  estimated_cost_usd: number;
  usage_percent: number;
  cap_state: CapState;
  reset_at: string;
  messages_used: number | null;
  messages_quota: number | null;
}

export interface Entitlement {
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

export interface User {
  id: string;
  install_id: string;
  revenuecat_app_user_id: string;
  status: string;
  locale: string;
  timezone: string;
  created_at: string;
}

export interface SessionResponse {
  access_token: string;
  user: User;
  entitlements: Entitlement;
  allowed_models: Model[];
  enabled_model_ids: string[];
  usage_state: UsageState;
}

export type BrainstormAgentName = "coordinator" | "research" | "logic" | "creative";

export interface BrainstormAgentSummary {
  agent: BrainstormAgentName;
  label: string;
  summary: string;
}

export interface BrainstormResult {
  agents: BrainstormAgentSummary[];
  synthesis: string;
  next_actions: string[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  brainstormResult?: BrainstormResult;
}

export interface ChatUsageEvent {
  actual_cost_usd: number;
  estimated_cost_usd: number;
  model_id: string;
  conversation_id: string;
}

export interface ApiError {
  code: string;
  message: string;
}
