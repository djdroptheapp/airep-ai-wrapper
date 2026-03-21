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

**Goal**: Replace stub executor with a real `NanoGptTopupExecutor` that makes live HTTP calls to the NanoGPT API.

**Files changed**:
- `apps/api/src/services/topup-executor.ts` — full rewrite: `NanoGptTopupExecutor`, `createDefaultExecutor()` factory, `executeTopupJob()` returning `{ attempt, final_status }`
- `apps/api/src/app.ts` — new endpoint `POST /admin/topup/execute-pending`

**Executor interface** (`PaymentExecutor`):
```typescript
interface PaymentExecutor {
  name: string;
  execute(job: ProviderTopupJob): Promise<{
    success: boolean;
    response_json: string;    // always present: includes http_status, tx_hash, amount, raw
    error_message: string | null;
  }>;
}
```

**Job state transitions**:
- `pending` → `processing` (execute-pending picks up and marks it)
- `processing` → `succeeded` (2xx from NanoGPT top-up endpoint)
- `processing` → `failed` (non-2xx or network error; error_message set)

**Duplicate prevention**:
- `checkAndMaybeTopUp()` calls `findPendingOrProcessing()` before creating a new job
- Only blocks on `pending` or `processing` status; `failed` jobs allow a fresh attempt
- `execute-pending` also checks — returns 404 if no `pending` job exists

**Executor env var precedence** (most specific wins):
1. `NANOGPT_TOPUP_BASE_URL` / `NANOGPT_TOPUP_API_KEY` (dedicated top-up creds)
2. `NANOGPT_BASE_URL` / `NANOGPT_API_KEY` (shared chat creds)
3. Falls back to `StubPaymentExecutor` if neither is set
- `NANOGPT_TOPUP_PATH` overrides the HTTP path (default: `/topup`)

**Admin endpoint** `POST /admin/topup/execute-pending`:
- Auth: `x-admin-api-key` header
- 404 `no_pending_job` if queue is empty
- 200 `{ executor, job, attempt, final_status }` on execution
- `attempt.response_json` always includes `{ http_status, tx_hash, amount_usd, raw }`

**What remains before production-safe use**:
1. Confirm correct NanoGPT top-up endpoint path (set `NANOGPT_TOPUP_PATH` if different from `/topup`)
2. Verify NanoGPT API response shape for tx_hash field name
3. Consider adding a cron trigger for `execute-pending` (currently manual-only)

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
