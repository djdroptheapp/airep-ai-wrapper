# Nexsphere (艾瑞普 AI Chat)

## Overview

**Nexsphere** is a ChatGPT-style chat product powered by NanoGPT. Traditional Chinese UI. Primary features: Chat + Brainstorm mode toggle, true token streaming over SSE, free tier (5 messages/month, kimi-k2.5:cloud only), paid tier (all models), message persistence in PostgreSQL.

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

## Cap States

- `normal` — under soft cap
- `soft_warning` — 60–85% of monthly budget
- `downgraded` — 85–100% (falls back to cheaper model)
- `hard_stop` — 100%+ (requests blocked)
