export interface Model {
  id: string;
  label: string;
  supports_stream: boolean;
  tier: string;
  availability: "active" | "inactive";
}

export type CapState = "normal" | "soft_warning" | "downgraded" | "hard_stop";

export interface UsageState {
  estimated_cost_usd: number;
  usage_percent: number;
  cap_state: CapState;
  reset_at: string;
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
  usage_state: UsageState;
}

export interface BrainstormInput {
  topic: string;
  goal: string;
  context: string;
  constraints: string;
}

export interface BrainstormSections {
  problem_reframe: string;
  idea_list: string[];
  top_3: string[];
  next_steps: string[];
}

export interface BrainstormResultEvent {
  sections: BrainstormSections;
  model_id: string;
  actual_cost_usd: number;
  estimated_cost_usd: number;
}

export interface ApiError {
  code: string;
  message: string;
}
