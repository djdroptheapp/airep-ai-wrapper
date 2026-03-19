create table if not exists users (
  id uuid primary key,
  install_id text not null unique,
  revenuecat_app_user_id text not null,
  apple_sub text,
  status text not null,
  locale text not null default 'zh-TW',
  timezone text not null default 'Asia/Taipei',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists users_revenuecat_app_user_id_idx
  on users (revenuecat_app_user_id);

create table if not exists entitlements (
  user_id uuid primary key references users(id) on delete cascade,
  plan_id text not null,
  status text not null,
  will_renew boolean not null,
  expires_at timestamptz not null,
  grace_until timestamptz,
  synced_at timestamptz not null,
  rc_event_id text,
  cap_override numeric(10,2)
);

create index if not exists entitlements_status_expires_at_idx
  on entitlements (status, expires_at desc);

create table if not exists conversations (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  default_model_id text not null,
  last_message_at timestamptz not null,
  deleted_at timestamptz
);

create index if not exists conversations_user_last_message_idx
  on conversations (user_id, last_message_at desc);

create table if not exists messages (
  id uuid primary key,
  conversation_id uuid not null references conversations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null,
  content text not null,
  model_id text not null,
  request_id text not null unique,
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists messages_conversation_created_at_idx
  on messages (conversation_id, created_at asc);

create table if not exists usage_events (
  request_id text primary key,
  user_id uuid not null references users(id) on delete cascade,
  conversation_id uuid references conversations(id) on delete set null,
  model_id text not null,
  status text not null,
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  estimated_cost_usd numeric(10,4) not null default 0,
  actual_cost_usd numeric(10,4) not null default 0,
  cap_state text not null,
  error_code text,
  created_at timestamptz not null default now()
);

create index if not exists usage_events_user_created_at_idx
  on usage_events (user_id, created_at desc);

create table if not exists model_pricing_snapshots (
  id text primary key,
  provider text not null,
  model_id text not null,
  input_cost_per_1m numeric(12,6) not null,
  output_cost_per_1m numeric(12,6) not null,
  reasoning_cost_per_1m numeric(12,6) not null default 0,
  effective_from timestamptz not null,
  effective_to timestamptz,
  fetched_at timestamptz not null default now()
);

create index if not exists model_pricing_snapshots_model_effective_from_idx
  on model_pricing_snapshots (provider, model_id, effective_from desc);

create table if not exists cost_ledger (
  usage_event_id text not null references usage_events(request_id) on delete cascade,
  pricing_snapshot_id text not null references model_pricing_snapshots(id),
  cogs_usd numeric(10,4) not null,
  billable boolean not null,
  reason text not null,
  currency text not null default 'USD',
  created_at timestamptz not null default now()
);

create index if not exists cost_ledger_usage_event_id_idx
  on cost_ledger (usage_event_id);

create table if not exists feature_flags (
  id bigserial primary key,
  flag_key text not null,
  scope text not null,
  target_id text,
  value_json jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  updated_at timestamptz not null default now()
);

create unique index if not exists feature_flags_unique_target_idx
  on feature_flags (flag_key, scope, target_id);

create table if not exists admin_controls (
  id bigserial primary key,
  control_type text not null,
  target_user_id uuid not null references users(id) on delete cascade,
  value_json jsonb not null default '{}'::jsonb,
  reason text not null,
  created_by text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists admin_controls_target_user_id_idx
  on admin_controls (target_user_id, control_type);

create table if not exists revenuecat_webhook_events (
  event_id text primary key,
  environment text not null,
  payload_hash text not null,
  received_at timestamptz not null,
  processed_at timestamptz,
  status text not null
);
