create table if not exists user_model_prefs (
  user_id uuid not null references users(id) on delete cascade,
  model_id text not null,
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, model_id)
);

create index if not exists user_model_prefs_user_id_idx
  on user_model_prefs (user_id);
