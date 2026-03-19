# Database Package

This folder holds SQL migrations and future query helpers for the wrapper backend.

## Migrations

- Add new files under `packages/db/migrations/` using the next numeric prefix, such as `0002_add_feature.sql`.
- Do not edit an existing migration after it has been applied.
- Run `npm run db:migrate` from the repository root to apply pending migrations.
- The API workspace `start` script runs migrations automatically through `prestart`.
