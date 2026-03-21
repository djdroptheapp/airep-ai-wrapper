# Deploy Fix — Dev vs Production Routing

## Problem

The Express API on port 5000 had no root route, so `GET /` returned `Cannot GET /`.
The React UI only ran in Vite's dev server (port 5173) and was never included in the
production build.

## Solution

The Express API now serves the built React app as static files **in production**.
No separate web server or CDN is needed.

## How routing works

### Production (deployed to nexsphere.replit.app)

```
Browser → nexsphere.replit.app (port 5000)
                │
                ├─ /health               → Express JSON handler
                ├─ /sessions             → Express JSON handler
                ├─ /models               → Express JSON handler
                ├─ /chat                 → Express SSE handler
                ├─ /usage/me             → Express JSON handler
                ├─ /entitlements/me      → Express JSON handler
                ├─ /webhooks/revenuecat  → Express JSON handler
                ├─ /admin/usage-summary  → Express JSON handler
                ├─ /assets/...           → express.static → apps/web/dist/assets/
                └─ * (all other GETs)    → apps/web/dist/index.html (SPA fallback)
```

API routes are registered first. `express.static` runs after, serving Vite build
artifacts (`/assets/...`, `/favicon.ico`, etc.). The catch-all `GET *` handler
returns `index.html` so React Router (if added later) works without 404s.

### Development (local / Replit workspace)

Two processes run in parallel:

```
Port 5000  → Express API (npm run dev → tsx watch src/server.ts)
Port 5173  → Vite dev server (npm run dev --workspace @airep/web)
                │
                └─ Vite proxy: /sessions, /models, /chat, /usage, /entitlements
                   → http://localhost:5000
```

`apps/web/dist/` does **not** need to exist in dev — the static serving code checks
`fs.existsSync(WEB_DIST)` and skips silently if the directory is missing.

## Build order

```
npm run build
  1. npm run build --workspace @airep/db   → packages/db/dist/
  2. npm run build --workspace @airep/web  → apps/web/dist/  (tsc + vite build)
  3. npm run build --workspace @airep/api  → apps/api/dist/  (tsc)
```

The web build **must** run before the API starts in production so that
`apps/web/dist/` exists when Express looks for it.

## Static file path

The API resolves the web dist directory at startup:

```typescript
const WEB_DIST = process.env.WEB_DIST_PATH
  ?? path.resolve(process.cwd(), "../web/dist");
```

`process.cwd()` is `apps/api/` when started via `npm run start --workspace @airep/api`
(npm workspaces sets CWD to the workspace directory). So `../web/dist` resolves to
`apps/web/dist/` in both the Replit VM environment and standard local setups.

Override with `WEB_DIST_PATH=/absolute/path/to/web/dist` if the process is started
from a different working directory.

## Deployment config (`.replit`)

```
build = ["npm", "run", "build"]          # db → web → api
run   = ["npm", "run", "start", "--workspace", "@airep/api"]
         # prestart: migrations → start: node dist/src/server.js
```
