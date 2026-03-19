# nano-gpt-wrapper (艾瑞普 AI Wrapper)

## Overview

A full-stack AI chat application that wraps LLM providers with built-in cost controls, usage quotas, and subscription management via RevenueCat.

## Architecture

This is an **npm workspaces monorepo**:

- **`apps/api/`** — Express + TypeScript REST API (backend)
- **`apps/mobile/`** — React Native / Expo mobile app (not deployed here)
- **`packages/db/`** — PostgreSQL schema, migrations, and pg client
- **`packages/config/`** — Shared model catalog config
- **`packages/core/`** — Shared domain logic (placeholder)
- **`scripts/migrate.js`** — Database migration runner

## Tech Stack

- **Runtime**: Node.js 20
- **Language**: TypeScript (compiled via `tsc`, dev via `tsx watch`)
- **Framework**: Express
- **Database**: PostgreSQL (Replit managed)
- **Auth**: JWT (`jsonwebtoken`)
- **Validation**: Zod
- **Testing**: Vitest

## Development

The API runs on **port 5000** using:
```
npm run dev --workspace @airep/api
```

This uses `tsx watch` for hot-reloading.

## Database

- Replit PostgreSQL provisioned and connected via `DATABASE_URL`
- Migrations live in `packages/db/migrations/`
- Run migrations: `npm run db:migrate`

## Required Environment Variables

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string (set by Replit) |
| `APP_JWT_SECRET` | Secret for signing JWT tokens |
| `ADMIN_API_KEY` | Key for admin API endpoints |
| `REVENUECAT_WEBHOOK_SECRET` | Secret for RevenueCat webhook verification |
| `PORT` | Server port (set to 5000) |
| `NODE_ENV` | Environment (development/production) |
| `DEFAULT_MODEL_ID` | Default AI model (nano-basic) |
| `DEFAULT_FALLBACK_MODEL_ID` | Fallback model (nano-basic) |
| `DEFAULT_MONTHLY_COST_BUDGET_USD` | Monthly budget cap in USD (10) |
| `SOFT_CAP_PERCENT` | Soft warning threshold (60%) |
| `DOWNGRADE_CAP_PERCENT` | Model downgrade threshold (85%) |
| `HARD_CAP_PERCENT` | Hard stop threshold (100%) |

## Deployment

- **Target**: Autoscale
- **Build**: `npm run build` (compiles TypeScript)
- **Run**: `npm run start --workspace @airep/api` (runs compiled JS)
- The `prestart` hook runs database migrations automatically

## Cap States

- `normal` — under soft cap
- `soft_warning` — 60–85% of monthly budget
- `downgraded` — 85–100% (falls back to cheaper model)
- `hard_stop` — 100%+ (requests blocked)
