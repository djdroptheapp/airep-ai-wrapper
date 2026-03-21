# Nexsphere (艾瑞普 AI Chat)

## Overview

**Nexsphere** is a ChatGPT-style chat product powered by NanoGPT. Traditional Chinese UI. Primary features: Chat + Brainstorm mode toggle, true token streaming over SSE, free tier (5 messages/month, kimi-k2.5:cloud only), paid tier (all models), message persistence in PostgreSQL, per-user model preference settings with a full model catalog.

**Brand colors**: bg `#1A1B26`, fg `#FFFFE8`, accent `#3D59A1`.

## Architecture

This is an **npm workspaces monorepo**:

- **`apps/api/`** — Express + TypeScript REST API (backend, port 5000)
- **`apps/web/`** — React 18 + Vite chat UI (frontend, port 5173 dev)
- **`apps/mobile/`** — React Native / Expo mobile app (not deployed here)
- **`packages/db/`** — PostgreSQL schema, migrations, and pg client
- **`packages/config/`** — Shared model catalog config
- **`packages/core/`** — Shared domain logic (placeholder)
- **`scripts/migrate.js`** — Database migration runner

## Tech Stack

### Backend (`apps/api/`)
- **Runtime**: Node.js 20
- **Language**: TypeScript (compiled via `tsc`, dev via `tsx watch`)
- **Framework**: Express
- **Database**: PostgreSQL (Replit managed)
- **Auth**: JWT (`jsonwebtoken`)
- **Validation**: Zod
- **Testing**: Vitest

### Frontend (`apps/web/`)
- **Framework**: React 18 + Vite
- **Language**: TypeScript
- **Styling**: Tailwind CSS v3
- **State**: zustand (session store + chat store)
- **Data fetching**: TanStack Query v5
- **Streaming**: native fetch + `ReadableStream` SSE parser
- **API contract**: documented in `apps/web/API_CONTRACT.md`

## Development

The API runs on **port 5000** using the root dev script:
```
npm run dev
```

This builds `@airep/db` first (fast, ~1s), then starts `tsx watch` for hot-reloading in `apps/api`.

## Build System

The monorepo uses a three-step build:
1. `npm run build --workspace @airep/db` — compiles `packages/db/src/*.ts` → `packages/db/dist/`
2. `npm run build --workspace @airep/web` — tsc check + `vite build` → `apps/web/dist/`
3. `npm run build --workspace @airep/api` — compiles `apps/api/src/*.ts` → `apps/api/dist/src/`

`@airep/db` package.json: `main: "dist/index.js"` (production), `types: "dist/index.d.ts"`

## Database

- Replit PostgreSQL provisioned and connected via `DATABASE_URL`
- Migrations live in `packages/db/migrations/`
- Run migrations: `npm run db:migrate`
- Migrations run automatically via `prestart` hook before each production start

## Required Secrets

| Variable | Source | Description |
|----------|--------|-------------|
| `DATABASE_URL` | Auto (Replit) | PostgreSQL connection string |
| `APP_JWT_SECRET` | Replit Secret | JWT signing secret |
| `ADMIN_API_KEY` | Replit Secret | Admin endpoint authentication |
| `NANOGPT_API_KEY` | Replit Secret | NanoGPT provider API key |
| `NANOGPT_BASE_URL` | Replit Secret | NanoGPT API base URL |
| `REVENUECAT_WEBHOOK_SECRET` | Replit Secret | RevenueCat webhook signature |

## Environment Variables (non-secret)

Set in `.replit` `[userenv.shared]`:
- `PORT=5000`, `NODE_ENV=development`, `APP_BASE_URL`
- `DEFAULT_MODEL_ID=nano-basic`, `DEFAULT_FALLBACK_MODEL_ID=nano-basic`
- `DEFAULT_MONTHLY_COST_BUDGET_USD=10`
- `SOFT_CAP_PERCENT=60`, `DOWNGRADE_CAP_PERCENT=85`, `HARD_CAP_PERCENT=100`

## Deployment

- **Target**: Reserved VM
- **Build command**: `npm run build` (db → web → api)
- **Run command**: `npm run start --workspace @airep/api`
  - `prestart` hook runs `node ../../scripts/migrate.js` (safe, idempotent)
  - `start` runs `node dist/src/server.js` (compiled JS, no tsx)
- Production server entry: `apps/api/dist/src/server.js`
- The Express API serves `apps/web/dist/` as static files in production.
  All non-API GET routes return `index.html` (SPA fallback).
  See `DEPLOY_FIX.md` for full dev vs prod routing explanation.

## Nano Provider Top-up Executor (T013)

**Goal**: Production-safe, pluggable top-up executor architecture. Never pretends success when the real payment path is unknown.

**Files changed**:
- `apps/api/src/services/topup-executor.ts` — full rewrite: pluggable executor architecture with structured error taxonomy
- `apps/api/src/types.ts` — `TopupExecutor` union extended, `TopupErrorCode` type added
- `apps/api/src/app.ts` — `POST /admin/topup/execute-pending` endpoint with enriched response shape

### Executor Architecture

```
PaymentExecutor (interface)
├── name: TopupExecutor           — stored in DB attempt row
├── endpointDescription: string   — shown in admin response
└── execute(job): Promise<TopupExecutionResult>

Concrete executors:
  NotConfiguredExecutor  (name: "not_configured")
    — Default when credentials absent
    — Always fails with error_code: "executor_not_configured"
    — Never simulates success

  NanoGptDirectTopupExecutor  (name: "nano_direct")
    — Real HTTP POST to NanoGPT top-up endpoint
    — Status: endpoint path UNCONFIRMED (returned 404 at /topup)
    — Full error classification (see taxonomy below)
    — env: NANOGPT_BASE_URL + NANOGPT_API_KEY

  StubPaymentExecutor  (name: "stub")
    — Dev/test only, NOT the default
    — Simulates success WITHOUT making any real HTTP call
    — Must be instantiated explicitly (never created by factory)
```

### Error Taxonomy (`TopupErrorCode`)

| Code | Trigger | Operator Action |
|------|---------|-----------------|
| `endpoint_not_found` | HTTP 404 | Set `NANOGPT_TOPUP_PATH` to correct path |
| `auth_error` | HTTP 401/403 | Check `NANOGPT_API_KEY` |
| `provider_rejected` | HTTP 4xx/5xx other | Check NanoGPT account/status |
| `network_error` | fetch() throws | Check DNS, TLS, firewall |
| `executor_not_configured` | No creds set | Set `NANOGPT_BASE_URL` + `NANOGPT_API_KEY` |

### `createDefaultExecutor()` decision tree

1. `NANOGPT_BASE_URL` + `NANOGPT_API_KEY` set → `NanoGptDirectTopupExecutor`
   - Uses `NANOGPT_TOPUP_BASE_URL` / `NANOGPT_TOPUP_API_KEY` if present (dedicated top-up creds)
   - Path: `NANOGPT_TOPUP_PATH` (default: `/topup`)
2. Otherwise → `NotConfiguredExecutor` — fails explicitly, never pretends success

### Job state machine

```
pending → processing → succeeded  (2xx from provider)
                     → failed     (non-2xx, network error, or not_configured)
```

Every `failed` job allows a fresh `pending` job on the next balance check.
`pending` and `processing` jobs block new job creation (duplicate prevention).

### Admin endpoint `POST /admin/topup/execute-pending`

Response shape:
```json
{
  "executor": {
    "name": "nano_direct",
    "endpoint": "https://nano-gpt.com/api/v1/topup"
  },
  "job": {
    "id": "...",
    "provider": "nanogpt",
    "amount_usd": 40,
    "trigger": "manual",
    "status": "failed",
    "completed_at": "2026-03-21T09:00:23.390Z",
    "error_message": "HTTP 404"
  },
  "attempt": {
    "id": "...",
    "executor": "nano_direct",
    "status": "failed",
    "error_code": "endpoint_not_found",
    "error_message": "HTTP 404",
    "endpoint_url": "https://nano-gpt.com/api/v1/topup",
    "http_status": 404,
    "tx_hash": null,
    "attempted_at": "2026-03-21T09:00:23.390Z"
  },
  "final_status": "failed"
}
```

### What is now production-safe

- No silent stub successes — `NotConfiguredExecutor` is the explicit fallback
- Every attempt row has: executor name, endpoint URL called, HTTP status, error_code, full raw response
- State machine is idempotent — processing jobs can't be double-triggered
- Duplicate job prevention survives restarts

### What is still required before real Nano top-up can be enabled

See "NanoGPT XNO Direct Deposit Flow (T013-C)" section below for the current status.

The three remaining secrets are: `NANOGPT_NANO_DEPOSIT_ADDRESS`, `NANO_WALLET_SEED`, `NANO_NODE_RPC_URL`.

Cron trigger not yet wired — execution is manual-only via the admin endpoint.

## NanoGPT XNO Direct Deposit Flow (T013-C)

**Goal**: Correct NanoGPT credit top-up via XNO direct deposit. Replaces the failed `/topup` path.

### Verified NanoGPT API surface

| Path | Method | Result |
|------|--------|--------|
| `https://nano-gpt.com/api/v1/models` | GET | 200 — model catalog |
| `https://nano-gpt.com/api/receive-nano` | POST + Bearer | 200 ✅ — receives XNO blocks, returns balance |
| `https://nano-gpt.com/api/v1/topup` | POST | 404 — no direct credit API |
| `https://nano-gpt.com/api/user/balance` | GET | "Invalid session" — session-cookie only |

**`POST /api/receive-nano` response shape** (verified live):
```json
{"receivedBlocks": [], "failedReceivableBlocks": [], "balance": "0", "accountOpenedBy": ""}
```

### XNO deposit flow — 6 steps

```
Step 1 — Get deposit address       verified: fails clearly with deposit_address_not_configured ✅
  Source: NANOGPT_NANO_DEPOSIT_ADDRESS env var
  Operator: nano-gpt.com → Account Settings → Deposit XNO

Step 2 — Balance before            verified: POST /api/receive-nano returns balance_before_raw ✅
  POST https://nano-gpt.com/api/receive-nano
  Authorization: Bearer <NANOGPT_API_KEY>

Step 3 — Validate wallet config    verified: fails clearly with nano_wallet_not_configured ✅
  Checks NANO_WALLET_SEED + NANO_NODE_RPC_URL

Step 4 — Send XNO                  pending (wallet secrets needed)
  Records sent_tx_hash on success

Step 5 — Trigger receive           implemented (runs after step 4)
  POST https://nano-gpt.com/api/receive-nano
  Records received_blocks, balance_after_raw

Step 6 — Reconcile                 implemented
  balance_after > balance_before → confirmed → job: succeeded
  no change → reconciliation_failed → job: failed
```

### Reconciliation fields in `attempt.xno`

`deposit_address`, `balance_before_raw`, `balance_after_raw`, `amount_raw_estimated`,
`sent_tx_hash`, `receive_nano_response_before`, `receive_nano_response_after`,
`received_blocks`, `failed_receivable_blocks`, `reconciliation_status`, `reconciliation_note`

### Error codes specific to XNO flow

| Code | When |
|------|------|
| `deposit_address_not_configured` | `NANOGPT_NANO_DEPOSIT_ADDRESS` not set |
| `nano_wallet_not_configured` | `NANO_WALLET_SEED` or `NANO_NODE_RPC_URL` not set |
| `nano_send_failed` | XNO send transaction rejected or not yet implemented |
| `receive_nano_failed` | `POST /api/receive-nano` returned non-200 |
| `reconciliation_failed` | Balance did not increase after send+receive |

### Secrets still required

| Secret | Where to get it |
|--------|-----------------|
| `NANOGPT_NANO_DEPOSIT_ADDRESS` | nano-gpt.com → Account Settings → Deposit XNO |
| `NANO_WALLET_SEED` | 64-char hex seed of a Nano wallet holding XNO |
| `NANO_NODE_RPC_URL` | Nano node RPC, e.g. `https://proxy.nanos.cc/proxy` |
| `NANO_USD_RATE` | Optional: current XNO/USD rate (default: 0.0015) |

## Multi-Language i18n (T012)

Five supported languages: `en`, `zh-TW`, `zh-CN`, `ko`, `ja`.

**Auto-detection**: On new user creation, language is detected from `Accept-Language` request header and stored in `users.locale`.

**Storage**: `users.locale` column (already existed). No new migrations needed.

**Backend endpoints**:
- `GET /settings/language` → `{ lang: "zh-TW" }`
- `PUT /settings/language` → validates and updates `users.locale`; returns `{ ok: true }`

**Frontend**:
- `apps/web/src/i18n.ts` — flat `StringKey → string` translation tables for all 5 languages + `t(lang, key, vars?)` function with `{n}` interpolation support
- `apps/web/src/hooks/useT.ts` — `useT()` React hook: reads `language` from session store, returns bound `t()` function
- Language stored in session store (`language` field, initialized from `navigator.language` before bootstrap, overridden by `user.locale` after bootstrap)
- Language selector UI in **SettingsPanel** (radio-style list, top of settings panel)
- On language change: immediate optimistic store update → `PUT /settings/language` → rollback on error

All UI strings (mode buttons, placeholders, empty states, error messages, quota banners, settings labels, brainstorm sections) go through `useT()`.

## Provider Balance Pipeline (T009)

Three new DB tables (migration `0002_provider_balance.sql`):
- `provider_balance_snapshots` — records each balance check result
- `provider_topup_jobs` — pending/processing/succeeded/failed jobs
- `provider_topup_attempts` — execution records per job

Services:
- `services/balance-monitor.ts` — `checkAndMaybeTopUp()`, `fetchProviderBalance()`. Thresholds: low=`$15`, target=`$40`.
- `services/topup-executor.ts` — `PaymentExecutor` interface + `StubPaymentExecutor`. Ready to swap in `nano_to` executor.

Triggering:
- After every RevenueCat entitlement activation (non-blocking, fire-and-forget)
- `POST /admin/balance-check` (manual trigger)
- Future: cron job calls `checkAndMaybeTopUp(deps, "cron", {})`

Duplicate prevention: before creating a job, checks for any existing `pending` or `processing` job for the same provider.

Admin endpoints:
- `GET /admin/provider-balance` — latest snapshot + pending/recent jobs + recent attempts
- `POST /admin/balance-check` — manually trigger a balance check

## Cap States

- `normal` — under soft cap
- `soft_warning` — 60–85% of monthly budget
- `downgraded` — 85–100% (falls back to cheaper model)
- `hard_stop` — 100%+ (requests blocked)
