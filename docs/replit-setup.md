# Replit Setup Notes

## Deploy Target

- Use `Reserved VM Deployment`
- Start command: `npm run dev --workspace @airep/api` for development
- Production start command after build: `npm run start --workspace @airep/api`

## Required Secrets

Use the names from [`.env.example`](/D:/nano-gpt-wrapper/.env.example).

## Database

- Provision Replit PostgreSQL
- Run `npm run db:migrate` after `DATABASE_URL` is configured
- Keep pricing snapshots append-only

## Operational Defaults

- Default monthly budget: `10 USD`
- Soft cap: `60%`
- Downgrade cap: `85%`
- Hard cap: `100%`
- Default and fallback model: `nano-basic`
