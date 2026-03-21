create table if not exists provider_balance_snapshots (
  id uuid primary key,
  provider text not null default 'nanogpt',
  balance_usd numeric(10,4) not null,
  raw_response text not null default '{}',
  checked_at timestamptz not null default now()
);

create index if not exists provider_balance_snapshots_checked_at_idx
  on provider_balance_snapshots (provider, checked_at desc);

create table if not exists provider_topup_jobs (
  id uuid primary key,
  provider text not null default 'nanogpt',
  status text not null default 'pending',
  amount_usd numeric(10,4) not null,
  trigger text not null,
  trigger_meta text not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  error_message text
);

create index if not exists provider_topup_jobs_status_created_at_idx
  on provider_topup_jobs (status, created_at desc);

create table if not exists provider_topup_attempts (
  id uuid primary key,
  job_id uuid not null references provider_topup_jobs(id) on delete cascade,
  executor text not null default 'stub',
  status text not null default 'pending',
  response_json text,
  error_message text,
  attempted_at timestamptz not null default now()
);

create index if not exists provider_topup_attempts_job_id_idx
  on provider_topup_attempts (job_id, attempted_at desc);
