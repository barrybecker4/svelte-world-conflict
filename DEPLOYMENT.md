# Deployment Guide

This guide explains how to deploy the games and their WebSocket infrastructure to Cloudflare.

## 🏗️ Architecture

The deployment consists of:

1. **WebSocket Worker** (Durable Objects) - Handles real-time connections (shared by all games)
2. **Separate Cloudflare Pages Projects** - Each game has its own Pages project. Canonical production hosts are custom subdomains of `barrybecker4.org` (legacy `*.pages.dev` hostnames still exist for redirects / YouTube links — see [Custom domains and Bulk Redirects](#custom-domains-and-bulk-redirects)):
   - World Conflict: `https://world-conflict.barrybecker4.org/`
   - Galactic Conflict: `https://galactic-conflict.barrybecker4.org/`
   - Galactopoly: `https://galactopoly.barrybecker4.org/`
   - Into the Singularity: `https://into-the-singularity.barrybecker4.org/`
   - Tic Tac Toe: `https://tic-tac-toe.barrybecker4.org/` (package `tic-tac-toe`, binding `TIC_TAC_TOE_KV`; attach custom domain if missing)
   - Quantum Tic-Tac-Toe: `https://quantum-tic-tac-toe.barrybecker4.org/`
   - Sudoku Race: `https://sudoku-race.barrybecker4.org/`
   - Matchwise: `https://matchwise.barrybecker4.org/`
   - Babble: `https://babble.barrybecker4.org/`
   - Word Shake (package `boggle`): `https://word-shake.barrybecker4.org/`
   - Tank Battle: `https://tank-battle.barrybecker4.org/` (room worker `tank-battle-room`)
   - Warfront: `https://warfront.barrybecker4.org/` (room worker `warfront-room`)
   - Snake: `https://snake.barrybecker4.org/` (room worker `snake-room`)
   - Web Hockey: `https://web-hockey.barrybecker4.org/` (room worker `web-hockey-room`)
   - Space War: `https://space-war.barrybecker4.org/`
   - Capablanca Shogi: `https://capablanca-shogi.barrybecker4.org/`
   - Fermi Showdown: `https://fermi-showdown.barrybecker4.org/`
   - Depths & Dragons: `https://depths-and-dragons.barrybecker4.org/`
   - Barricade: `https://barricade.barrybecker4.org/`
   - Code Cracker: `https://code-cracker.barrybecker4.org/`
   - Q-Day: `https://q-day.barrybecker4.org/`
   - Ethics Check: `https://ethics-check.barrybecker4.org/`
   - Usage Stats: `https://usage-stats.barrybecker4.org/` (read-only dashboard — not a game)
   - Account platform: `https://account.barrybecker4.org/` (optional Platform Accounts — not a game)

Each game communicates with the worker via HTTP (for notifications) and WebSocket (for real-time updates).

### Account platform

The `account-platform` package is the optional auth/profile app for multiplayer games (magic-link login, display name, newsletter opt-in via Resend Audiences). Guests play without an account. See [ADR 0016](docs/adr/0016-platform-player-accounts.md) and [packages/account-platform/README.md](packages/account-platform/README.md).

- **Package**: `packages/account-platform`
- **Local dev**: `npm run dev:wrangler -w account-platform` → `http://localhost:5191`
- **Shared `AUTH_KV`**: same namespace as Depths & Mastery Quest (`f78b2e9e…`)
- **Production**: set `AUTH_COOKIE_DOMAIN=.barrybecker4.org`, `AUTH_APP_BASE_URL=https://account.barrybecker4.org`, `RESEND_AUDIENCE_ID`, plus existing `SESSION_SIGNING_SECRET` / `RESEND_API_KEY` / `AUTH_FROM_EMAIL`
- **SSO cutover (Depths / Mastery Quest)**: games dual-read legacy host cookies then issue/clear `bb4_auth_session`. Production Pages vars must include `AUTH_COOKIE_DOMAIN=.barrybecker4.org` and the **same** `SESSION_SIGNING_SECRET` as account-platform. Optional `ACCOUNT_PLATFORM_URL` overrides the default account origin used for host sign-in deep-links.
- **Catalog**: the static site at `barrybecker4.org/multiplayer-games/` only deep-links to `https://account.barrybecker4.org/login?next=…` (not hosted in this repo).
- **Deploy**: create a Git-connected Pages project (watch `packages/account-platform/**`) or `npm run deploy -w account-platform`

### Usage Stats Dashboard

The `usage-stats` package is a **read-only** Cloudflare Pages app that aggregates daily stats from each game KV namespace listed in `packages/usage-stats/wrangler.toml`. It does not run game logic or use the WebSocket worker.

- **Package**: `packages/usage-stats`
- **Local dev**: `npm run dev:usage-stats` (from monorepo root) or `npm run dev:wrangler -w usage-stats`
- **Deploy (automatic)**: Connect a Cloudflare Pages project to Git — see [Create Usage Stats Pages Project](#step-1c-create-usage-stats-pages-project). Pushes that touch `packages/usage-stats/*` (or its shared dependencies) trigger a rebuild.
- **Deploy (manual)**: `npm run deploy -w usage-stats` — uploads `dist` via Wrangler CLI. Does **not** enable automatic rebuilds on git push. Use only for one-off or emergency deploys when Git integration is unavailable.
- **KV bindings**: Managed through [`packages/usage-stats/wrangler.toml`](packages/usage-stats/wrangler.toml) (`[env.production]` / `[env.preview]`). Add each game’s binding there; do not configure the same bindings in the Pages dashboard (Cloudflare reports they are managed via Wrangler).
- **Data source**: Each game writes daily blobs at `{prefix}{YYYY-MM-DD}` (e.g. `wc_stats:2026-06-09`, `babble_stats:2026-07-14`). Usage stats reads these keys across namespaces; no new KV namespace is required beyond each game’s own.

If you previously created `usage-stats` with `npm run deploy -w usage-stats` (direct upload), delete that project and recreate it via **Connect to Git** so it behaves like the game projects.

### Multi-Game Deployment Strategy

Each game is deployed as a **separate Cloudflare Pages project** with:
- **Independent builds**: Only rebuilds when its own code changes (via build watch paths)
- **Isolated code**: Each build only includes code from its package directory
- **Separate KV namespaces**: Each game uses its own KV storage
- **Shared WebSocket worker**: All games use the same worker for real-time communication

## 📋 Prerequisites

1. Cloudflare account (free tier can work for low load)
2. Wrangler CLI: `npm install -g wrangler`
3. Logged into Wrangler: `wrangler login`
4. KV namespaces created (see below)

## 🗄️ Step 1: Create KV Namespaces

Each game needs its own KV namespace. Create them using Wrangler:

### Game Specific KV Namespaces

```bash
# Create production namespace (Wrangler 3+)
npx wrangler kv namespace create "<game-name>_KV"

# Create preview namespace (for preview deployments)
npx wrangler kv namespace create "<game-name>_KV" --preview
```

Use a descriptive label such as `WORLD_CONFLICT_KV`, `QUANTUM_TTT_KV`, or `TIC_TAC_TOE_KV` so it matches the binding name in `wrangler.toml` and the Pages dashboard. Older Wrangler 2 used `wrangler kv:namespace create` (colon); current CLI uses `kv namespace` (subcommand).

Update the namespace IDs in `packages/world-conflict/wrangler.toml`:
**Note:** For Cloudflare Pages deployments, KV bindings are configured in the dashboard (see Step 4), 
but you can keep these in `wrangler.toml` for local development.


```toml
[env.production]
kv_namespaces = [
    { binding = "<game-name>_KV", id = "your-production-id" }
]

[env.preview]
kv_namespaces = [
    { binding = "<game-name>_KV", id = "your-preview-id" }
]
```

## 🔌 Step 2: Deploy WebSocket Worker

The WebSocket worker must be deployed first since the game depends on it.

```bash
# From monorepo root (recommended)
npm run deploy:worker

# Or from the worker package
cd packages/multiplayer-framework/src/worker
npx wrangler deploy
```

**Expected output:**
```
✨ Uploading...
✨ Deployment complete!
🌍  https://multiplayer-games-websocket.<your-subdomain>.workers.dev
```

**Important:** The worker name is configured as `multiplayer-games-websocket` to serve all multiplayer games. This creates a new worker deployment.

### Geographic Routing

The WebSocket worker uses **location hints** to ensure players from different countries can join the same game. All Durable Objects are routed to Western North America (`wnam`) by default, which ensures:

- ✅ Players from California, Japan, Europe, etc. can all join the same game
- ✅ Consistent routing across all Cloudflare datacenters
- ✅ Low-latency access for most users (especially in Americas and Asia-Pacific)

This is configured automatically in the worker code - no additional setup required.

### Verify Worker Deployment

Test the health endpoint:

```bash
curl https://multiplayer-games-websocket.<your-subdomain>.workers.dev/health
```

Expected response: `WebSocket worker is healthy`

### Worker memory limit

The WebSocket worker runs in Cloudflare's workerd runtime with a **~128MB V8 heap limit** (same locally with `wrangler dev`). Long-running games that send full game state on every tick can exhaust this limit. Into the Singularity trims broadcast payloads (macro history and event log) so live WebSocket updates stay small; clients load full state from `GET /api/game/[gameId]/state` when needed. Other games should avoid sending unbounded or very large payloads in frequent notifications.

## 🎮 Step 3: Set Up Cloudflare Pages Projects

Each game needs its own Cloudflare Pages project. You can set them up via the dashboard (recommended) or continue using Wrangler CLI for manual deployments.

### Option A: Cloudflare Dashboard (Recommended for CI/CD)

See the [Multi-Game Pages Setup](#-multi-game-pages-setup) section below for detailed instructions on setting up separate Pages projects with build watch paths.

### Option B: Manual Deployment via Wrangler CLI

#### Deploy World Conflict

```bash
# Navigate back to monorepo root
cd ../../../..

# Build and deploy the game
npm run deploy -w world-conflict
```

Or from the world-conflict directory:

```bash
cd packages/world-conflict
npm run build
npx wrangler pages deploy dist
```

**Expected output:**
```
✨ Success! Uploaded 123 files
✨ Deployment complete!
🌍  https://world-conflict.barrybecker4.org
```

## Custom domains and Bulk Redirects

Production play URLs use clean subdomains under `barrybecker4.org` (no `pages.dev` GUID suffixes). Attach one custom domain per Pages project in the dashboard (**Custom domains → Set up a custom domain**), e.g. `warfront.barrybecker4.org`.

### Keep legacy `*.pages.dev` working

Adding a custom domain does **not** redirect `*.pages.dev` by itself. Use account-level **Bulk Redirects** so YouTube and old links still work:

| Source (actual Pages hostname) | Target |
| --- | --- |
| `https://babble-ay2.pages.dev/` | `https://babble.barrybecker4.org/` |
| `https://barricade.pages.dev/` | `https://barricade.barrybecker4.org/` (update source hostname after first Pages deploy if Cloudflare assigns a GUID suffix) |
| `https://q-day.pages.dev/` | `https://q-day.barrybecker4.org/` (update source hostname after first Pages deploy if Cloudflare assigns a GUID suffix) |
| `https://ethics-check.pages.dev/` | `https://ethics-check.barrybecker4.org/` (update source hostname after first Pages deploy if Cloudflare assigns a GUID suffix) |
| `https://boggle-10g.pages.dev/` | `https://word-shake.barrybecker4.org/` |
| `https://capablanca-shogi.pages.dev/` | `https://capablanca-shogi.barrybecker4.org/` |
| `https://depths-and-dragons.pages.dev/` | `https://depths-and-dragons.barrybecker4.org/` |
| `https://fermi-showdown.pages.dev/` | `https://fermi-showdown.barrybecker4.org/` |
| `https://galactic-conflict.pages.dev/` | `https://galactic-conflict.barrybecker4.org/` |
| `https://galactopoly.pages.dev/` | `https://galactopoly.barrybecker4.org/` |
| `https://into-the-singularity.pages.dev/` | `https://into-the-singularity.barrybecker4.org/` |
| `https://matchwise-arr.pages.dev/` | `https://matchwise.barrybecker4.org/` |
| `https://quantum-tic-tac-toe.pages.dev/` | `https://quantum-tic-tac-toe.barrybecker4.org/` |
| `https://snake-5zb.pages.dev/` | `https://snake.barrybecker4.org/` |
| `https://web-hockey.pages.dev/` | `https://web-hockey.barrybecker4.org/` (update source hostname after first Pages deploy if Cloudflare assigns a GUID suffix) |
| `https://space-war-8ty.pages.dev/` | `https://space-war.barrybecker4.org/` |
| `https://sudoku-race.pages.dev/` | `https://sudoku-race.barrybecker4.org/` |
| `https://tank-battle-1p8.pages.dev/` | `https://tank-battle.barrybecker4.org/` |
| `https://usage-stats.pages.dev/` | `https://usage-stats.barrybecker4.org/` |
| `https://warfront-9e6.pages.dev/` | `https://warfront.barrybecker4.org/` |
| `https://world-conflict.pages.dev/` | `https://world-conflict.barrybecker4.org/` |
| `https://tic-tac-toe-4u7.pages.dev/` | `https://tic-tac-toe.barrybecker4.org/` (after custom domain is attached) |

Include path preservation (`/*` → `/$1`) and use **301** permanent redirects. A ready-to-import list lives at [`docs/bulk-redirects-pages-dev.csv`](docs/bulk-redirects-pages-dev.csv). Re-check source hostnames with `npx wrangler pages project list` if Cloudflare ever renames a project subdomain.

Do **not** delete or disable `*.pages.dev` until Bulk Redirects have been live long enough that YouTube / bookmarks no longer need the old host (and preferably until descriptions are updated). Disabling `pages.dev` without redirects breaks old links.

### Hub site

Public catalog: `https://barrybecker4.org/multiplayer-games/` (also `…/programming-projects/multiplayer-games.html`). Update play links there to the `*.barrybecker4.org` hosts.

## 🔧 Configuration

### WebSocket Worker URL

Each multiplayer game sets the shared worker URL in its own `src/lib/websocket-config.ts`, exporting `WEBSOCKET_CONFIG` from `multiplayer-framework/shared` (see e.g. [`packages/world-conflict/src/lib/websocket-config.ts`](packages/world-conflict/src/lib/websocket-config.ts) or [`packages/quantum-tic-tac-toe/src/lib/websocket-config.ts`](packages/quantum-tic-tac-toe/src/lib/websocket-config.ts)):

```typescript
export const WEBSOCKET_CONFIG: WebSocketConfig = {
    workerUrl: 'https://multiplayer-games-websocket.<your-subdomain>.workers.dev',
    localHost: 'localhost:8787' // optional; omit if the game uses the default
};
```

The client uses `wss://` against `workerUrl` in production and the local worker port in development.

### Environment Variables

Most configuration is done via:
- KV bindings in `wrangler.toml`
- WebSocket URL in `websocket-config.ts`

**AdSense Environment Variables (Optional):**

The AdSense environment variables are configured in `wrangler.toml` using a top-level `[vars]` section. This makes them available during the build process.

**If you get a "Binding name already in use" error:**

This means `VITE_ADSENSE_PUBLISHER_ID` (or another variable) is already defined in your Cloudflare Pages dashboard. To fix:

1. Go to your Pages project → **Settings** → **Environment Variables**
2. Check if `VITE_ADSENSE_PUBLISHER_ID` or `VITE_ADSENSE_AD_UNIT_ID` are already listed
3. If they exist, **delete them** from the dashboard
4. The variables in `wrangler.toml` will then be used instead

**Alternative: Using Dashboard Instead of wrangler.toml**

If you prefer to use the dashboard:
1. Remove the `[vars]` section from `wrangler.toml`
2. In the Cloudflare Pages dashboard → **Settings** → **Environment Variables**
3. Click **Add variable**
4. Enter the variable name and value
5. **Do NOT check "Encrypt"** - leave it as a plain text variable (secrets are only available at runtime, not build time)
6. Make sure to add it for both **Production** and **Preview** environments

**Note:** You cannot have the same variable defined in both `wrangler.toml` and the dashboard - this causes binding name conflicts.

## 🧪 Testing Deployment

### 1. Test WebSocket Worker

```bash
# Health check
curl https://multiplayer-games-websocket.barrybecker4.workers.dev/health

# Test notification endpoint
curl -X POST https://multiplayer-games-websocket.barrybecker4.workers.dev/notify \
  -H "Content-Type: application/json" \
  -d '{"gameId":"test","message":{"type":"gameUpdate","gameState":{}}}'
```

### 2. Test Game Deployment (Manual)

1. Visit your Cloudflare Pages URL for the game and run it


### 3. Test Game Deployment (Automated E2E Tests)

**Local / CI smoke tests** (lobby → play): see [docs/E2E.md](docs/E2E.md). E2E workflows are manual-only; trigger via the Actions tab → workflow → 'Run workflow', or `gh workflow run e2e-smoke.yml --ref <branch>`.

**Production smoke** (all catalog games on `*.barrybecker4.org`):

```bash
export E2E_CLEANUP_SECRET='your-long-secret'   # same secret as each Pages project
npm run test:e2e:prod:smoke
# or one game:
npm run test:e2e:prod:smoke:one -- world-conflict
```

**Production playthrough** (short finishes to a real end-state; warfront / into-the-singularity / babble stay smoke-only):

```bash
export E2E_CLEANUP_SECRET='your-long-secret'
npm run test:e2e:prod:playthrough
npm run test:e2e:prod:playthrough:one -- matchwise
npm run test:e2e:prod:smoke -w tank-battle && npm run test:e2e:prod:playthrough -w tank-battle
```

Set `E2E_CLEANUP_SECRET` on each catalog Cloudflare Pages project so tests can `DELETE /api/e2e/cleanup` after themselves. Allowlist: [`scripts/prod-e2e-games.json`](scripts/prod-e2e-games.json). Details: [docs/E2E.md](docs/E2E.md#production-smoke-catalog-games).

Per-package full production suite (where configured):

```bash
npm run test:e2e:prod -w world-conflict
```

This will:
- Run e2e tests against the deployed app
- Test multiplayer functionality with real WebSocket connections
- Create real game data in production KV/DO storage (cleaned up when `E2E_CLEANUP_SECRET` is set)

**Tips:**
- Use `--headed` via `npx playwright test smoke --config=playwright.config.production.ts --headed` inside a package
- Override URL: `BASE_URL=https://… npm run test:e2e:prod:smoke -w <package>`
- See `docs/E2E.md` for the full matrix and report paths

### 4. Check Logs

View worker logs in real-time:

```bash
cd packages/multiplayer-framework/src/worker
npx wrangler tail
```

## 🎯 Multi-Game Pages Setup

This section explains how to set up separate Cloudflare Pages projects for each game, enabling automatic deployments and efficient builds.

### Deploy-build test gates

Each Pages package uses [`scripts/pages-build.mjs`](scripts/pages-build.mjs). When `CF_PAGES=1` (Cloudflare) or `VERIFY_BUILD=1` (`npm run build:ci`), the build:

1. On **Cloudflare Pages only**: skips Playwright (wrangler-based E2E is unreliable in the Pages build VM — empty/`dist` 404s and multi-minute timeouts). Unit tests still run.
2. Installs Playwright Chromium when E2E will run (local `VERIFY_BUILD=1` without `CF_PAGES`)
3. Runs Vitest (`npm run test`) when defined — fails the deploy on failure
4. For **depths-and-dragons**, also runs `npm run test -w @dnd/game-core` (includes integration tests)
5. Locally (`VERIFY_BUILD=1`, not on Pages): runs `test:e2e:smoke` and `test:e2e:waiting-room` when defined
6. Runs `vite build`

Browser E2E for deploy confidence: Manual GitHub Actions smoke/waiting-room workflows (trigger via Actions tab → workflow → 'Run workflow', or `gh workflow run e2e-smoke.yml --ref <branch>`), or `npm run build:ci -w <pkg>` on a developer machine.

Local `npm run build` (without those env vars) stays a plain Vite build. Manual `npm run deploy -w <pkg>` uses `build:ci` (includes E2E when not on Pages).

### Cloudflare build settings (copy-paste)

For every **game** Pages project:

- **Build output directory:** `dist`
- **Node version:** `20` (or `22`)
- **Root directory:** `packages/<game>` (see per-project lines below)
- **Build command:** install from the monorepo root, then `build:ci` in that package

**world-conflict**

- Root directory: `packages/world-conflict`
- Build command: `cd ../.. && npm install && cd packages/world-conflict && npm run build:ci`

**galactic-conflict**

- Root directory: `packages/galactic-conflict`
- Build command: `cd ../.. && npm install && cd packages/galactic-conflict && npm run build:ci`

**galactopoly**

- Root directory: `packages/galactopoly`
- Build command: `cd ../.. && npm install && cd packages/galactopoly && npm run build:ci`

**into-the-singularity**

- Root directory: `packages/into-the-singularity`
- Build command: `cd ../.. && npm install && cd packages/into-the-singularity && npm run build:ci`

**fermi-showdown**

- Root directory: `packages/fermi-showdown`
- Build command: `cd ../.. && npm install && cd packages/fermi-showdown && npm run build:ci`

**quantum-tic-tac-toe**

- Root directory: `packages/quantum-tic-tac-toe`
- Build command: `cd ../.. && npm install && cd packages/quantum-tic-tac-toe && npm run build:ci`

**barricade**

- Root directory: `packages/barricade`
- Build command: `cd ../.. && npm install && cd packages/barricade && npm run build:ci`
- Build output directory: `dist`
- Production KV binding `BARRICADE_KV` is a placeholder in `packages/barricade/wrangler.toml` under `[env.production]` until you create the namespace and paste the id
- No room worker. The shared WebSocket worker URL is already set in `packages/barricade/src/lib/websocket-config.ts`

**ethics-check**

- Root directory: `packages/ethics-check`
- Build command: `cd ../.. && npm install && cd packages/ethics-check && npm run build:ci`
- Output directory: `dist`
- Production KV binding `ETHICS_CHECK_KV` id `3bdc080d54d34ca6893cdb162b11f382` in `packages/ethics-check/wrangler.toml` under `[env.production]` / `[env.preview]`
- No room worker. The shared WebSocket worker URL is already set in `packages/ethics-check/src/lib/websocket-config.ts`

**q-day**

- Root directory: `packages/q-day`
- Build command: `cd ../.. && npm install && cd packages/q-day && npm run build:ci`
- Build output directory: `dist`
- Production KV binding `Q_DAY_KV` id `d6b422bcaa924368abff51364aaa1a1c` in `packages/q-day/wrangler.toml` under `[env.production]` / `[env.preview]`
- No room worker. The shared WebSocket worker URL is already set in `packages/q-day/src/lib/websocket-config.ts`

**tic-tac-toe**

- Root directory: `packages/tic-tac-toe`
- Build command: `cd ../.. && npm install && cd packages/tic-tac-toe && npm run build:ci`

**sudoku-race**

- Root directory: `packages/sudoku-race`
- Build command: `cd ../.. && npm install && cd packages/sudoku-race && npm run build:ci`

**matchwise**

- Root directory: `packages/matchwise`
- Build command: `cd ../.. && npm install && cd packages/matchwise && npm run build:ci`

**boggle**

- Root directory: `packages/boggle`
- Build command: `cd ../.. && npm install && cd packages/boggle && npm run build:ci`

**babble**

- Root directory: `packages/babble`
- Build command: `cd ../.. && npm install && cd packages/babble && npm run build:ci`
- Production KV namespace `BABBLE_KV` is set in `packages/babble/wrangler.toml` under `[env.production]` (create via `npx wrangler kv namespace create "BABBLE_KV"` if missing)

**depths-and-dragons**

- Root directory: `packages/depths-and-dragons`
- Build command: `cd ../.. && npm install && cd packages/depths-and-dragons && npm run build:ci`
- Environment variables (Production + Preview): `E2E_DND_HOST_EMAIL`, `SESSION_SIGNING_SECRET` (same values as the repository secrets — required for waiting-room E2E during the deploy build)

**tank-battle**

- Root directory: `packages/tank-battle`
- Build command: `cd ../.. && npm install && cd packages/tank-battle && npm run build:ci`

**warfront**

- Root directory: `packages/warfront`
- Build command: `cd ../.. && npm install && cd packages/warfront && npm run build:ci`
- Production KV namespace `WARFRONT_KV` is set in `packages/warfront/wrangler.toml` under `[env.production]` (create via `npx wrangler kv namespace create "WARFRONT_KV"` if missing)
- **Room worker required first:** deploy `warfront-room` before the first Pages build (`npm run deploy:warfront-room`), or the Pages service binding fails with `Script … not found`

**snake**

- Root directory: `packages/snake`
- Build command: `cd ../.. && npm install && cd packages/snake && npm run build:ci`
- Build output directory: `dist`
- Production KV binding `SNAKE_KV` is set in `packages/snake/wrangler.toml`
- **Room worker required first:** deploy `snake-room` before the first Pages build (`npm run deploy:snake-room`), or the Pages service binding fails with `Script … not found`

**web-hockey**

- Root directory: `packages/web-hockey`
- Build command: `cd ../.. && npm install && cd packages/web-hockey && npm run build:ci`
- Build output directory: `dist`
- Production KV binding `WEB_HOCKEY_KV` is set in `packages/web-hockey/wrangler.toml`
- **Room worker required first:** deploy `web-hockey-room` before the first Pages build (`npm run deploy:web-hockey-room`), or the Pages service binding fails with `Script … not found`

**space-war**

- Root directory: `packages/space-war`
- Build command: `cd ../.. && npm install && cd packages/space-war && npm run build:ci`

**capablanca-shogi**

- Root directory: `packages/capablanca-shogi`
- Build command: `cd ../.. && npm install && cd packages/capablanca-shogi && npm run build:ci`

**mastery-quest**

- Root directory: `packages/mastery-quest`
- Build command: `cd ../.. && npm install && cd packages/mastery-quest && npm run build:ci`

**usage-stats** (repo-root install; different output path)

- Root directory: `/` (leave blank if the dashboard has no leading-slash field)
- Build command: `npm install && npm run build:ci -w usage-stats`
- Build output directory: `packages/usage-stats/dist`

Builds are longer than a Vite-only build (Playwright Chromium install + Vitest + smoke + waiting-room). If Chromium fails on missing OS libraries, change [`scripts/pages-build.mjs`](scripts/pages-build.mjs) to use `npx playwright install --with-deps chromium`.

### Step 1: Create Galactic Conflict Pages Project

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages**
2. Click **Create application** → **Pages** → **Connect to Git**
3. Connect your repository (GitHub/GitLab)
4. Configure the project using the [Cloudflare build settings](#cloudflare-build-settings-copy-paste) for `galactic-conflict`
5. Click **Save and Deploy**

### Step 1b: Create Quantum Tic-Tac-Toe Pages Project

Use the same dashboard flow as [Step 1](#step-1-create-galactic-conflict-pages-project), with the [quantum-tic-tac-toe settings](#cloudflare-build-settings-copy-paste).

The package [`packages/quantum-tic-tac-toe/package.json`](packages/quantum-tic-tac-toe/package.json) `prebuild` builds `multiplayer-framework`; the app depends on `shared-ui` via the workspace lockfile at the repo root, so the full repository must be connected (same as the other games).

### Step 1b2: Create Barricade Pages Project

Use the same dashboard flow as [Step 1](#step-1-create-galactic-conflict-pages-project), with the [barricade settings](#cloudflare-build-settings-copy-paste).

Use **Connect to Git** (not direct upload via `wrangler pages deploy`) so pushes rebuild automatically. The package [`packages/barricade/package.json`](packages/barricade/package.json) `prebuild` builds `multiplayer-framework`; `shared-ui` is linked via the workspace lockfile at the repo root.

There is no Barricade room worker. Players use the shared worker already deployed as `multiplayer-games-websocket`.

After the first Git-based deploy, configure [build watch paths](#for-barricade-project) and the [KV binding](#for-barricade) below. Paste the real `BARRICADE_KV` namespace id into `wrangler.toml` before that deploy, or production saves will miss the namespace.

### Step 1b3: Create Q-Day Pages Project

Use the same dashboard flow as [Step 1](#step-1-create-galactic-conflict-pages-project), with the [q-day settings](#cloudflare-build-settings-copy-paste).

Use **Connect to Git** (not direct upload via `wrangler pages deploy`) so pushes rebuild automatically. The package [`packages/q-day/package.json`](packages/q-day/package.json) `prebuild` builds `multiplayer-framework`; `shared-ui` is linked via the workspace lockfile at the repo root.

There is no Q-Day room worker. Players use the shared worker already deployed as `multiplayer-games-websocket`.

After the first Git-based deploy, configure [build watch paths](#for-q-day-project) and the [KV / SSO bindings](#for-q-day) below. `Q_DAY_KV` id `d6b422bcaa924368abff51364aaa1a1c` is already in `packages/q-day/wrangler.toml` and `packages/usage-stats/wrangler.toml`.

### Step 1b4: Create Ethics Check Pages Project

Use the same dashboard flow as [Step 1](#step-1-create-galactic-conflict-pages-project), with the [ethics-check settings](#cloudflare-build-settings-copy-paste).

Use **Connect to Git** (not direct upload via `wrangler pages deploy`) so pushes rebuild automatically. The package [`packages/ethics-check/package.json`](packages/ethics-check/package.json) `prebuild` builds `multiplayer-framework`; `shared-ui` is linked via the workspace lockfile at the repo root.

There is no Ethics Check room worker. Players use the shared worker already deployed as `multiplayer-games-websocket`.

After the first Git-based deploy, configure [build watch paths](#for-ethics-check-project) and the [KV / SSO bindings](#for-ethics-check) below. `ETHICS_CHECK_KV` id `3bdc080d54d34ca6893cdb162b11f382` is already in `packages/ethics-check/wrangler.toml` and `packages/usage-stats/wrangler.toml`. Commit and push those id updates before the first production build if they are not on `master` yet.

### Step 1c: Create Usage Stats Pages Project

Use this when setting up automatic deployments for the usage-stats dashboard. If an existing `usage-stats` project was created via `wrangler pages deploy` (direct upload), delete it first — direct-upload projects do not rebuild on git push.

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages**
2. Click **Create application** → **Pages** → **Connect to Git**
3. Connect your repository (same repo as the game projects)
4. Configure the project using the [usage-stats settings](#cloudflare-build-settings-copy-paste) (repo root, not `packages/usage-stats`)
5. Click **Save and Deploy**

The package [`packages/usage-stats/package.json`](packages/usage-stats/package.json) `prebuild` builds `multiplayer-framework`; the app depends on `shared-ui` and workspace packages via the lockfile at the repo root. **Use monorepo-root build settings** (above), not `packages/usage-stats` as the root directory — the subdirectory approach is unreliable for this package because of workspace aliases and `prebuild` dependencies.

**Root directory field:** enter the value with no leading or trailing spaces or tabs. A bad value produces `Cannot find cwd: /opt/buildhome/repo/	 packages/usage-stats` (note the stray whitespace before `packages`).

After the first Git-based deploy, configure [build watch paths](#for-usage-stats-project) and [all game KV bindings](#for-usage-stats) below.

### Step 1e: Create Sudoku Race Pages Project

Use the same dashboard flow as [Step 1](#step-1-create-galactic-conflict-pages-project), with the [sudoku-race settings](#cloudflare-build-settings-copy-paste).

Use **Connect to Git** (not direct upload via `wrangler pages deploy`) so pushes rebuild automatically. The package [`packages/sudoku-race/package.json`](packages/sudoku-race/package.json) `prebuild` builds `multiplayer-framework`; `shared-ui` is linked via the workspace lockfile at the repo root.

After the first Git-based deploy, configure [build watch paths](#for-sudoku-race-project) and the [KV binding](#for-sudoku-race) below.

### Step 1f: Create Matchwise Pages Project

Use the same dashboard flow as [Step 1](#step-1-create-galactic-conflict-pages-project), with the [matchwise settings](#cloudflare-build-settings-copy-paste).

Use **Connect to Git** (not direct upload via `wrangler pages deploy`) so pushes rebuild automatically. The package [`packages/matchwise/package.json`](packages/matchwise/package.json) `prebuild` builds `multiplayer-framework`; `shared-ui` is linked via the workspace lockfile at the repo root.

After the first Git-based deploy, configure [build watch paths](#for-matchwise-project) and the [KV binding](#for-matchwise) below.

### Step 1g: Create Babble Pages Project

Use the same dashboard flow as [Step 1](#step-1-create-galactic-conflict-pages-project), with the [babble settings](#cloudflare-build-settings-copy-paste).

Use **Connect to Git** (not direct upload via `wrangler pages deploy`) so pushes rebuild automatically. The package [`packages/babble/package.json`](packages/babble/package.json) `prebuild` builds `multiplayer-framework`; `shared-ui` and `word-dictionary` are linked via the workspace lockfile at the repo root.

After the first Git-based deploy, configure [build watch paths](#for-babble-project) and the [KV binding](#for-babble) below.

### Step 1h: Create Warfront Pages Project

Warfront needs **two** Cloudflare deployments (same pattern as Tank Battle / Space War):

1. **Room worker** (`warfront-room`) — Durable Object that runs the 10 Hz simulation
2. **Pages app** (`warfront`) — SvelteKit UI and API routes

Deploy the room worker **before** connecting Pages to Git (or before the first successful Pages build):

```bash
npm run deploy:warfront-room
# Or: npm run deploy -w warfront   # deploys room worker, then Pages via Wrangler CLI
```

Then create the Pages project:

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages**
2. Click **Create application** → **Pages** → **Connect to Git**
3. Connect the same monorepo repository
4. Configure using the [warfront settings](#cloudflare-build-settings-copy-paste)
5. Click **Save and Deploy**

After the first Git-based deploy, configure [build watch paths](#for-warfront-project), [KV + service bindings](#for-warfront), and the `ROOM_WORKER_URL` variable below.

### Step 1i: Create Snake Pages Project

Snake needs two Cloudflare deployments:

1. **Room worker** (`snake-room`) — Durable Object that runs the authoritative simulation
2. **Pages app** (`snake`) — SvelteKit UI and API routes

Deploy the room worker from the repository root before connecting Pages to Git:

```bash
npx wrangler login
npm run deploy:snake-room
```

From `packages/snake`, use `npm run deploy:room` instead.

Then create the Pages project:

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages**
2. Click **Create application** → **Pages** → **Import an existing Git repository**
3. Select the same monorepo repository
4. Set project name to `snake` and production branch to `master`
5. Configure using the [snake settings](#cloudflare-build-settings-copy-paste)
6. Click **Save and Deploy**

After the first Git-based deploy, configure [build watch paths](#for-snake-project), [KV + service bindings](#for-snake), and the `ROOM_WORKER_URL` variable below, then retry the deployment.

### Step 1j: Create Web Hockey Pages Project

Web Hockey needs two Cloudflare deployments:

1. **Room worker** (`web-hockey-room`) — Durable Object that runs the authoritative 30 Hz simulation
2. **Pages app** (`web-hockey`) — SvelteKit UI and API routes

Deploy the room worker from the repository root before connecting Pages to Git:

```bash
npx wrangler login
npm run deploy:web-hockey-room
```

From `packages/web-hockey`, use `npm run deploy:room` instead.

Then create the Pages project:

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages**
2. Click **Create application** → **Pages** → **Import an existing Git repository** (Connect to Git)
3. Select the same monorepo repository
4. Set project name to `web-hockey` and production branch to `master`
5. Configure using the [web-hockey settings](#cloudflare-build-settings-copy-paste)
6. Click **Save and Deploy**

After the first Git-based deploy, configure [build watch paths](#for-web-hockey-project), [KV + service bindings](#for-web-hockey), and the `ROOM_WORKER_URL` variable below, then retry the deployment.

### Step 2: Configure Build Watch Paths

Configure build watch paths so each project only rebuilds when its own code changes.

**Glob syntax:** Cloudflare watch paths use a single `*` (e.g. `packages/snake/*`), not git-style `**`. In Pages/Workers watch paths, `*` already matches across path separators, so `packages/foo/*` covers nested files under that package. See [Build watch paths](https://developers.cloudflare.com/pages/configuration/build-watch-paths/).

#### For World Conflict Project:

1. Go to your **svelte-world-conflict** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/world-conflict/*`
     - `packages/multiplayer-framework/*` (shared dependency)
   - **Exclude paths:**
     - `packages/galactic-conflict/*`
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Galactic Conflict Project:

1. Go to your **galactic-conflict** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/galactic-conflict/*`
     - `packages/multiplayer-framework/*` (shared dependency)
   - **Exclude paths:**
     - `packages/world-conflict/*`
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Barricade Project:

1. Go to your **barricade** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/barricade/*`
     - `packages/multiplayer-framework/*` (shared dependency)
     - `packages/shared-ui/*` (lobby / waiting room components)
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Q-Day Project:

1. Go to your **q-day** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/q-day/*`
     - `packages/multiplayer-framework/*` (shared dependency)
     - `packages/shared-ui/*` (lobby / waiting room components)
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Ethics Check Project:

1. Go to your **ethics-check** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/ethics-check/*`
     - `packages/multiplayer-framework/*` (shared dependency)
     - `packages/shared-ui/*` (lobby / waiting room components)
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Quantum Tic-Tac-Toe Project:

1. Go to your **quantum-tic-tac-toe** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/quantum-tic-tac-toe/*`
     - `packages/multiplayer-framework/*` (shared dependency)
     - `packages/shared-ui/*` (lobby / waiting room components)
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Sudoku Race Project:

1. Go to your **sudoku-race** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/sudoku-race/*`
     - `packages/multiplayer-framework/*` (shared dependency)
     - `packages/shared-ui/*` (lobby / waiting room components)
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Matchwise Project:

1. Go to your **matchwise** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/matchwise/*`
     - `packages/multiplayer-framework/*` (shared dependency)
     - `packages/shared-ui/*` (lobby / waiting room components)
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Babble Project:

1. Go to your **babble** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/babble/*`
     - `packages/multiplayer-framework/*` (shared dependency)
     - `packages/shared-ui/*` (lobby / waiting room components)
     - `packages/word-dictionary/*` (shared word list)
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Warfront Project:

1. Go to your **warfront** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/warfront/*`
     - `packages/multiplayer-framework/*` (shared dependency)
     - `packages/shared-ui/*` (lobby / waiting room components)
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Snake Project:

1. Go to your **snake** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/snake/*`
     - `packages/multiplayer-framework/*` (shared dependency)
     - `packages/shared-ui/*` (lobby / waiting room components)
     - `scripts/pages-build.mjs`
     - `package.json`
     - `package-lock.json`
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Web Hockey Project:

1. Go to your **web-hockey** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/web-hockey/*`
     - `packages/multiplayer-framework/*` (shared dependency)
     - `packages/shared-ui/*` (lobby / waiting room components)
     - `scripts/pages-build.mjs`
     - `package.json`
     - `package-lock.json`
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

#### For Usage Stats Project:

1. Go to your **usage-stats** Pages project
2. Navigate to **Settings** → **Builds**
3. Under **Build watch paths**, configure:
   - **Include paths:**
     - `packages/usage-stats/*`
     - `packages/multiplayer-framework/*` (shared dependency; `prebuild`)
     - `packages/shared-ui/*` (workspace dependency)
   - **Exclude paths:**
     - `packages/*/node_modules/*`
     - `.git/*`

### Step 3: Configure KV Namespace Bindings

Each Pages project needs its KV namespace bound in the dashboard.

#### For World Conflict:

Bindings and non-secret vars are declared in [`packages/world-conflict/wrangler.toml`](packages/world-conflict/wrangler.toml) (Pages project name: `world-conflict`).

- **KV**: `WORLD_CONFLICT_KV` (game) + `AUTH_KV` (shared `f78b2e9e…`)
- **Vars (preview/production)**: `AUTH_COOKIE_DOMAIN=.barrybecker4.org`, `AUTH_COOKIE_NAME=bb4_auth_session`, `ACCOUNT_PLATFORM_URL`, `AUTH_APP_BASE_URL`
- **Secret (required for SSO)**: `SESSION_SIGNING_SECRET` — same value as account-platform:
  ```bash
  npx wrangler pages secret put SESSION_SIGNING_SECRET --project-name=world-conflict
  ```

#### For Galactic Conflict:

Bindings and non-secret vars are declared in [`packages/galactic-conflict/wrangler.toml`](packages/galactic-conflict/wrangler.toml) (Git-connected Pages / Wrangler deploy picks them up — do not also add them in the dashboard).

- **KV**: `GALACTIC_CONFLICT_KV` (game) + `AUTH_KV` (shared `f78b2e9e…`, same as Depths / Mastery Quest / account-platform)
- **Vars (preview/production)**: `AUTH_COOKIE_DOMAIN=.barrybecker4.org`, `AUTH_COOKIE_NAME=bb4_auth_session`, `ACCOUNT_PLATFORM_URL`, `AUTH_APP_BASE_URL`
- **Secret**: `SESSION_SIGNING_SECRET` — same value as account-platform; set once with  
  `npx wrangler pages secret put SESSION_SIGNING_SECRET --project-name=galactic-conflict`  
  (local: root `.dev.vars`). Do not put the secret in `wrangler.toml`.

If the game KV namespace is missing:

```bash
npx wrangler kv namespace create "GALACTIC_CONFLICT_KV"
```

Then put the production id into `wrangler.toml` under `[env.production]` for `GALACTIC_CONFLICT_KV`.

#### For Barricade:

Bindings and non-secret vars are declared in [`packages/barricade/wrangler.toml`](packages/barricade/wrangler.toml) (Pages project name: `barricade`).

- **KV**: `BARRICADE_KV` (game; placeholder id `00000000000000000000000000000000` until you replace it) + `AUTH_KV` (shared `f78b2e9e…`, same as account-platform / Quantum Tic-Tac-Toe)
- **Vars (preview/production)**: `AUTH_COOKIE_DOMAIN=.barrybecker4.org`, `AUTH_COOKIE_NAME=bb4_auth_session`, `ACCOUNT_PLATFORM_URL`, `AUTH_APP_BASE_URL=https://barricade.barrybecker4.org`
- **Secret (required for SSO)**: `SESSION_SIGNING_SECRET` — same value as account-platform. Without it, the game treats players as guests.
  ```bash
  npx wrangler pages secret put SESSION_SIGNING_SECRET --project-name=barricade
  ```
  Cloudflare Pages only attaches secrets to **new deployments** — redeploy (or wait for the next Git deploy) after putting the secret.
- **WebSocket URL**: already set in [`packages/barricade/src/lib/websocket-config.ts`](packages/barricade/src/lib/websocket-config.ts) to the shared worker (`multiplayer-games-websocket`).

Create the game namespace (do not create a second `AUTH_KV`):

```bash
npx wrangler kv namespace create "BARRICADE_KV"
```

Then put that production id into `packages/barricade/wrangler.toml` under `[env.production]` and `[env.preview]` for `BARRICADE_KV` (same id in both; there is no separate preview namespace).

#### For Q-Day:

Bindings and non-secret vars are declared in [`packages/q-day/wrangler.toml`](packages/q-day/wrangler.toml) (Pages project name: `q-day`).

- **KV**: `Q_DAY_KV` (game; id `d6b422bcaa924368abff51364aaa1a1c`) + `AUTH_KV` (shared `f78b2e9e…`, same as account-platform / Quantum Tic-Tac-Toe)
- **Vars (preview/production)**: `AUTH_COOKIE_DOMAIN=.barrybecker4.org`, `AUTH_COOKIE_NAME=bb4_auth_session`, `ACCOUNT_PLATFORM_URL`, `AUTH_APP_BASE_URL=https://q-day.barrybecker4.org`
- **Secret (required for SSO)**: `SESSION_SIGNING_SECRET` — same value as account-platform. Without it, the game treats players as guests.
  ```bash
  npx wrangler pages secret put SESSION_SIGNING_SECRET --project-name=q-day
  ```
  Cloudflare Pages only attaches secrets to **new deployments** — redeploy (or wait for the next Git deploy) after putting the secret.
- **WebSocket URL**: already set in [`packages/q-day/src/lib/websocket-config.ts`](packages/q-day/src/lib/websocket-config.ts) to the shared worker (`multiplayer-games-websocket`).

`Q_DAY_KV` already exists (`d6b422bcaa924368abff51364aaa1a1c`). Do not create a second `AUTH_KV`. Same id is wired in `packages/usage-stats/wrangler.toml` for the dashboard.

#### For Ethics Check:

Bindings and non-secret vars are declared in [`packages/ethics-check/wrangler.toml`](packages/ethics-check/wrangler.toml) (Pages project name: `ethics-check`).

- **KV**: `ETHICS_CHECK_KV` (game; id `3bdc080d54d34ca6893cdb162b11f382`) + `AUTH_KV` (shared `f78b2e9e…`, same as account-platform / Q-Day)
- **Vars (preview/production)**: `AUTH_COOKIE_DOMAIN=.barrybecker4.org`, `AUTH_COOKIE_NAME=bb4_auth_session`, `ACCOUNT_PLATFORM_URL`, `AUTH_APP_BASE_URL=https://ethics-check.barrybecker4.org`
- **Secret (required for SSO)**: `SESSION_SIGNING_SECRET` — same value as account-platform. Without it, the game treats players as guests.
  ```bash
  npx wrangler pages secret put SESSION_SIGNING_SECRET --project-name=ethics-check
  ```
  Cloudflare Pages only attaches secrets to **new deployments** — redeploy (or wait for the next Git deploy) after putting the secret.
- **WebSocket URL**: already set in [`packages/ethics-check/src/lib/websocket-config.ts`](packages/ethics-check/src/lib/websocket-config.ts) to the shared worker (`multiplayer-games-websocket`).

`ETHICS_CHECK_KV` already exists (`3bdc080d54d34ca6893cdb162b11f382`). Do not create a second `AUTH_KV`. Same id is wired in `packages/usage-stats/wrangler.toml` for the dashboard.

#### For Quantum Tic-Tac-Toe:

1. Create KV namespaces if needed:
   ```bash
   npx wrangler kv namespace create "QUANTUM_TTT_KV"
   npx wrangler kv namespace create "QUANTUM_TTT_KV" --preview
   ```
2. In the **quantum-tic-tac-toe** Pages project → **Settings** → **Functions** → **KV Namespace Bindings**
3. **Variable name**: `QUANTUM_TTT_KV` (must match [`packages/quantum-tic-tac-toe/src/lib/server/KVStorage.ts`](packages/quantum-tic-tac-toe/src/lib/server/KVStorage.ts))
4. **KV namespace**: select the production namespace (repeat for Preview with the preview namespace if you use preview deployments)
5. Put the production namespace id into [`packages/quantum-tic-tac-toe/wrangler.toml`](packages/quantum-tic-tac-toe/wrangler.toml) under `[env.production]` for local `wrangler pages deploy` parity
6. **WebSocket URL**: multiplayer games use the shared worker. Set production URL in [`packages/quantum-tic-tac-toe/src/lib/websocket-config.ts`](packages/quantum-tic-tac-toe/src/lib/websocket-config.ts) (`WEBSOCKET_CONFIG.workerUrl`) to match your deployed worker (same pattern as World Conflict’s `websocket-config.ts`).

#### For Sudoku Race:

Bindings and non-secret vars are declared in [`packages/sudoku-race/wrangler.toml`](packages/sudoku-race/wrangler.toml).

- **KV**: `SUDOKU_RACE_KV` (game) + `AUTH_KV` (shared `f78b2e9e…`, same as account-platform / Galactic Conflict)
- **Vars (preview/production)**: `AUTH_COOKIE_DOMAIN=.barrybecker4.org`, `AUTH_COOKIE_NAME=bb4_auth_session`, `ACCOUNT_PLATFORM_URL`, `AUTH_APP_BASE_URL=https://sudoku-race.barrybecker4.org`
- **Secret (required for SSO)**: `SESSION_SIGNING_SECRET` — **same value as account-platform**. Without it, games always treat players as guests even when the catalog shows “Your Account”.
  ```bash
  npx wrangler pages secret put SESSION_SIGNING_SECRET --project-name=sudoku-race
  ```
  Cloudflare Pages only attaches secrets to **new deployments** — redeploy (or wait for the next Git deploy) after putting the secret.
- **WebSocket URL**: already set in [`packages/sudoku-race/src/lib/websocket-config.ts`](packages/sudoku-race/src/lib/websocket-config.ts) to the shared worker (`multiplayer-games-websocket`).

If the game KV namespace is missing:

```bash
npx wrangler kv namespace create "SUDOKU_RACE_KV"
```

Then put the production id into `wrangler.toml` under `[env.production]` for `SUDOKU_RACE_KV`.

#### For Matchwise:

Bindings and non-secret vars are declared in [`packages/matchwise/wrangler.toml`](packages/matchwise/wrangler.toml).

- **KV**: `MATCHWISE_KV` (game) + `AUTH_KV` (shared `f78b2e9e…`)
- **Vars (preview/production)**: `AUTH_COOKIE_DOMAIN=.barrybecker4.org`, `AUTH_COOKIE_NAME=bb4_auth_session`, `ACCOUNT_PLATFORM_URL`, `AUTH_APP_BASE_URL=https://matchwise.barrybecker4.org`
- **Secret (required for SSO)**: `SESSION_SIGNING_SECRET` — same value as account-platform:
  ```bash
  npx wrangler pages secret put SESSION_SIGNING_SECRET --project-name=matchwise
  ```
- **WebSocket URL**: already set in [`packages/matchwise/src/lib/websocket-config.ts`](packages/matchwise/src/lib/websocket-config.ts) to the shared worker (`multiplayer-games-websocket`).

#### Thin platform SSO (remaining games)

Every multiplayer Pages app binds shared **`AUTH_KV`** (`f78b2e9e…`) and auth vars in its `wrangler.toml`, then needs the **same** `SESSION_SIGNING_SECRET` as account-platform. Without the secret (or without a redeploy after putting it), the chip stays on “Guest” even when the catalog shows “Your Account”.

Already documented above: `galactic-conflict`, `world-conflict`, `sudoku-race`, `matchwise`, `snake`.

Also set for: `babble`, `barricade`, `boggle` (custom domain `word-shake.barrybecker4.org`), `capablanca-shogi`, `ethics-check`, `fermi-showdown`, `galactopoly`, `into-the-singularity`, `q-day`, `quantum-tic-tac-toe`, `space-war`, `splash`, `tank-battle`, `tic-tac-toe`, `warfront`, `web-hockey`.

```bash
# From repo root — value must match account-platform (e.g. root .dev.vars)
SECRET=$(grep '^SESSION_SIGNING_SECRET=' .dev.vars | cut -d= -f2-)
for project in babble barricade boggle capablanca-shogi fermi-showdown galactopoly into-the-singularity \
  ethics-check q-day quantum-tic-tac-toe space-war splash tank-battle tic-tac-toe warfront web-hockey; do
  printf '%s' "$SECRET" | npx wrangler pages secret put SESSION_SIGNING_SECRET --project-name="$project"
done
```

Redeploy each project (or wait for the next Git deploy) so Functions pick up the secret. Auth vars (`AUTH_COOKIE_DOMAIN`, `AUTH_COOKIE_NAME`, `ACCOUNT_PLATFORM_URL`, `AUTH_APP_BASE_URL`) ship via each package’s `wrangler.toml` `[env.preview]` / `[env.production]`.

#### For Babble:

1. Create KV namespaces if needed:
   ```bash
   npx wrangler kv namespace create "BABBLE_KV"
   npx wrangler kv namespace create "BABBLE_KV" --preview
   ```
2. Put the production namespace id into [`packages/babble/wrangler.toml`](packages/babble/wrangler.toml) under `[env.production]` (already done for the account that created `BABBLE_KV` / `BABBLE_KV_preview`).
3. In the **babble** Pages project → **Settings** → **Functions** → **KV Namespace Bindings**
4. **Variable name**: `BABBLE_KV` (must match [`packages/babble/src/lib/server/KVStorage.ts`](packages/babble/src/lib/server/KVStorage.ts))
5. **KV namespace**: select `BABBLE_KV` for Production (and `BABBLE_KV_preview` for Preview if you use preview deployments)
6. **AUTH_KV** + auth vars + `SESSION_SIGNING_SECRET`: see [Thin platform SSO (remaining games)](#thin-platform-sso-remaining-games).
7. **WebSocket URL**: already set in [`packages/babble/src/lib/websocket-config.ts`](packages/babble/src/lib/websocket-config.ts) to the shared worker (`multiplayer-games-websocket`).

#### For Warfront:

1. Create KV namespaces if needed (already done for the account that owns this repo’s IDs):
   ```bash
   npx wrangler kv namespace create "WARFRONT_KV"
   npx wrangler kv namespace create "WARFRONT_KV" --preview
   ```
2. Put the production / preview namespace ids into [`packages/warfront/wrangler.toml`](packages/warfront/wrangler.toml) and [`packages/warfront/worker/wrangler.toml`](packages/warfront/worker/wrangler.toml) (already set: production `dcb4d3a79f30455daed828c5d46d3874`, preview `c0496e6f284943ada8051d4beb2d5189`).
3. Deploy the room worker if not already live: `npm run deploy:warfront-room`
4. In the **warfront** Pages project → **Settings** → **Bindings** (or **Functions** → bindings):
   - **KV namespace binding**
     - Variable name: `WARFRONT_KV`
     - Namespace: `WARFRONT_KV` (Production); `WARFRONT_KV_preview` (Preview)
   - **Service binding**
     - Variable name: `WARFRONT_ROOM_SERVICE`
     - Service: `warfront-room`
   - **Environment variable**
     - Name: `ROOM_WORKER_URL`
     - Value: `https://warfront-room.barrybecker4.workers.dev` (Production + Preview)
5. Redeploy the Pages project so bindings take effect.
6. **Client WebSocket URLs** are already set in [`packages/warfront/src/lib/room-config.ts`](packages/warfront/src/lib/room-config.ts) (shared lobby worker + `warfront-room`).

#### For Snake:

Bindings and non-secret auth vars are in [`packages/snake/wrangler.toml`](packages/snake/wrangler.toml).

- **AUTH_KV** (shared `f78b2e9e…`) + **Secret**: `SESSION_SIGNING_SECRET` (same as account-platform):
  ```bash
  npx wrangler pages secret put SESSION_SIGNING_SECRET --project-name=snake
  ```

1. Deploy the room worker if it is not already live:
   ```bash
   # From the repository root
   npx wrangler login
   npm run deploy:snake-room
   ```
   From `packages/snake`, use `npm run deploy:room` instead.
2. In the **snake** Pages project → **Settings** → **Bindings** (or **Functions** → bindings), configure both Production and Preview:
   - **KV namespace binding**
     - Variable name: `SNAKE_KV`
     - Namespace: select the namespace whose id is configured in [`packages/snake/wrangler.toml`](packages/snake/wrangler.toml)
   - **Service binding**
     - Variable name: `SNAKE_ROOM_SERVICE`
     - Service: `snake-room`
   - **Environment variable**
     - Name: `ROOM_WORKER_URL`
     - Value: `https://snake-room.barrybecker4.workers.dev`
3. Redeploy the Pages project so the bindings take effect.
4. **Client WebSocket URLs** are already set in [`packages/snake/src/lib/room-config.ts`](packages/snake/src/lib/room-config.ts) (shared lobby worker + `snake-room`).

#### For Web Hockey:

1. Deploy the room worker if it is not already live:
   ```bash
   # From the repository root
   npx wrangler login
   npm run deploy:web-hockey-room
   ```
   From `packages/web-hockey`, use `npm run deploy:room` instead.
2. In the **web-hockey** Pages project → **Settings** → **Bindings** (or **Functions** → bindings), configure both Production and Preview:
   - **KV namespace binding**
     - Variable name: `WEB_HOCKEY_KV`
     - Namespace: `WEB_HOCKEY_KV` (Production); `WEB_HOCKEY_KV_preview` (Preview)
   - **Service binding**
     - Variable name: `WEB_HOCKEY_ROOM_SERVICE`
     - Service: `web-hockey-room`
   - **Environment variable**
     - Name: `ROOM_WORKER_URL`
     - Value: `https://web-hockey-room.barrybecker4.workers.dev`
3. Redeploy the Pages project so the bindings take effect.
4. **Client WebSocket URLs** are already set in [`packages/web-hockey/src/lib/room-config.ts`](packages/web-hockey/src/lib/room-config.ts) (shared lobby worker + `web-hockey-room`).

#### For Usage Stats:

Usage stats reads from **each game's** production KV namespace. Bindings are declared in [`packages/usage-stats/wrangler.toml`](packages/usage-stats/wrangler.toml) under `[env.production]` and `[env.preview]` (the Pages UI will say they are managed through Wrangler — do not also add them in the dashboard). When adding a game, append its binding + production/preview namespace IDs there:

- `WORLD_CONFLICT_KV` — World Conflict daily stats
- `GALACTIC_CONFLICT_KV` — Galactic Conflict daily stats
- `GALACTOPOLY_KV` — Galactopoly daily stats
- `INTO_THE_SINGULARITY_KV` — Into the Singularity daily stats
- `FERMI_SHOWDOWN_KV` — Fermi Showdown daily stats
- `QUANTUM_TTT_KV` — Quantum Tic-Tac-Toe daily stats
- `DND_KV` — Depths & Dragons daily stats
- `TANK_BATTLE_KV` — Tank Battle daily stats
- `SPACE_WAR_KV` — Space War daily stats
- `BOGGLE_KV` — Word Shake (Boggle) daily stats
- `BABBLE_KV` — Babble daily stats
- `MATCHWISE_KV` — Matchwise daily stats
- `CAPABLANCA_SHOGI_KV` — Capablanca Shogi Chess daily stats
- `SUDOKU_RACE_KV` — Sudoku Race daily stats
- `WARFRONT_KV` — Warfront daily stats
- `SNAKE_KV` — Snake daily stats
- `WEB_HOCKEY_KV` — Web Hockey daily stats
- `SPLASH_KV` — Splash daily stats
- `MQ_KV` — Mastery Quest daily stats
- `Q_DAY_KV` — Q-Day daily stats
- `BARRICADE_KV` — Barricade daily stats
- `CODE_CRACKER_KV` — Code Cracker daily stats
- `ETHICS_CHECK_KV` — Ethics Check daily stats
- `TIC_TAC_TOE_KV` — Tic-Tac-Toe daily stats

Use each game’s production KV namespace id (same id as that game’s own `wrangler.toml` `[env.production]` entry). Preview deployments use the preview ids in `[env.preview]`.

### Step 4: Verify Build Behavior

After setup, test that builds work correctly:

1. Make a change to `packages/world-conflict/src/routes/+page.svelte`
2. Push to your repository
3. Verify only the **world-conflict** project rebuilds
4. Make a change to `packages/galactic-conflict/src/routes/+page.svelte`
5. Push to your repository
6. Verify only the **galactic-conflict** project rebuilds
7. Make a change to `packages/usage-stats/src/routes/+page.svelte`
8. Push to your repository
9. Verify only the **usage-stats** project rebuilds

### Benefits of This Setup

- ✅ **Efficient builds**: Only rebuild what changed
- ✅ **Automatic deployments**: Deploy on every git push
- ✅ **Isolated builds**: Each build only includes its game's code
- ✅ **Independent scaling**: Each game can have different settings
- ✅ **Easy to add games**: Just create a new Pages project

## 🔄 Updating Deployments

### Preview deployments vs pull-request builds

Cloudflare Pages uses one preview system for both:

- a push to any **non-production branch**
- a **pull request**, which is just a preview deploy of that PR branch

There is no separate “PR builds” switch. If you want Cloudflare to keep building pull requests and posting preview URLs, leave **Settings → Builds → Branch control → Preview branch** enabled.

What you can turn off without losing PR builds:

1. Open each Pages project → **Settings** → **Builds** → **Branch control**
2. Leave **Enable automatic production branch deployments** on if you still want `master` pushes to deploy through Cloudflare’s Git builder
3. For previews, keep them **on**, but reduce noise:
   - **All non-Production branches** builds every branch push, including branches that never become a PR
   - **Custom branches** can include only the prefixes you actually use, or exclude `dependabot/*`
   - **None** turns off **both** unused branch previews **and** pull-request builds

If you are not opening preview URLs, the useful leftover is still the PR check/comment. That requires preview deployments to stay enabled.

Dependabot PRs in this repo can also consume the Free-plan **1 concurrent build** slot. Exclude `dependabot/*` if those previews are not useful.

### Ship everything with Wrangler (skips the Pages Git queue)

Git-connected Pages projects can still receive a Direct Upload:

```bash
# Workers first, then every Pages app, sequentially on this machine
npm run deploy:all

# Workers only
npm run deploy:workers

# One Pages app
node scripts/deploy-all.mjs --pages-only --package snake
```

`deploy:all` builds with `npm run build` (Vite) after Vitest. It does **not** run Playwright. Pass `--skip-tests` to skip Vitest as well.

GitHub Actions can do the Pages half in parallel. Add repository secrets `CLOUDFLARE_API_TOKEN` (Pages Edit + Workers Scripts Edit) and `CLOUDFLARE_ACCOUNT_ID`, then run **Actions → Deploy production → Run workflow**. The workflow deploys Workers first, then uploads Pages apps with `max-parallel: 4`.

This path does **not** disable Git integration. A later `master` push can still start Cloudflare Git builds according to each project’s watch paths.

### Update WebSocket Worker

```bash
npm run deploy:worker
# equivalent:
# cd packages/multiplayer-framework/src/worker && npx wrangler deploy
```

**Important:** After deploying with location hints, existing game sessions may need to be recreated. Players should create new games to ensure proper geographic routing.

### Update Games

If using dashboard setup with git integration, deployments happen automatically on push.

For manual deployments:

```bash
# World Conflict
npm run deploy -w world-conflict

# Galactic Conflict
npm run deploy -w galactic-conflict

# Into the Singularity (Pages + game-room worker; deploy room worker first)
npm run deploy -w into-the-singularity
# Room worker only (required once before first Pages deploy, or after DO changes):
npm run deploy:singularity-game-room

# Tic Tac Toe
npm run deploy -w tic-tac-toe

# Quantum Tic-Tac-Toe
npm run deploy -w quantum-tic-tac-toe

# Barricade (paste the real BARRICADE_KV id into wrangler.toml first)
npm run deploy -w barricade

# Q-Day (paste the real Q_DAY_KV id into wrangler.toml first)
npm run deploy -w q-day

# Ethics Check
npm run deploy -w ethics-check

# Sudoku Race
npm run deploy -w sudoku-race

# Matchwise
npm run deploy -w matchwise

# Babble
npm run deploy -w babble

# Tank Battle (Pages + room worker; deploy room worker first)
npm run deploy -w tank-battle
# Room worker only:
npm run deploy:tank-battle-room

# Warfront (Pages + room worker; deploy room worker first)
npm run deploy -w warfront
# Room worker only:
npm run deploy:warfront-room

# Snake (Pages + room worker; deploy room worker first)
npm run deploy -w snake
# Room worker only:
npm run deploy:snake-room

# Web Hockey (Pages + room worker; deploy room worker first)
npm run deploy -w web-hockey
# Room worker only:
npm run deploy:web-hockey-room

# Galactopoly
npm run deploy -w galactopoly

# Usage Stats (optional when Git integration is configured)
npm run deploy -w usage-stats
```

Each workspace `deploy` script runs `npm run build:ci && wrangler pages deploy dist` from that package (after `prebuild` builds `multiplayer-framework` where applicable). `build:ci` runs Vitest plus Playwright smoke/waiting-room (when present) before Vite. **Into the Singularity**, **Tank Battle**, **Space War**, **Warfront**, **Snake**, and **Web Hockey** also deploy a separate room worker first (`deploy:room`); Git-connected Pages builds will fail with `Script … not found` until that worker exists in your Cloudflare account. With Git-connected Pages projects (including **usage-stats**), prefer pushing to the repository instead of manual deploys.

## 🚨 Troubleshooting

### WebSocket Connection Fails

1. **Check worker is deployed:**
   ```bash
   curl https://multiplayer-games-websocket.barrybecker4.workers.dev/health
   ```

2. **Check browser console** for WebSocket errors

3. **Verify URL in config** matches deployed worker

### Players Can't Join from Different Countries

If players in different geographic locations (e.g., California and Japan) cannot join each other's games:

1. **Verify location hints are enabled** - Check that the worker code includes:
   ```typescript
   const durableObject = env.WEBSOCKET_SERVER.get(id, { locationHint: 'wnam' });
   ```

2. **Check worker logs** for routing errors:
   ```bash
   cd packages/multiplayer-framework/src/worker
   npx wrangler tail
   ```

3. **Test WebSocket connection** from both locations:
   - Check browser console for connection errors
   - Look for "WebSocket closed" or "Failed to connect" messages
   - Verify both players are connecting to the same gameId

4. **Alternative location hints** - If latency is poor for some regions, you can change the location hint in `worker/index.ts`:
   - `"wnam"` - Western North America (best for Americas + Asia-Pacific)
   - `"weur"` - Western Europe (best for Europe + Africa)
   - `"apac"` - Asia Pacific (best for Asia + Oceania)

**Note:** All players must connect after the location hint is deployed. Old game sessions may not work across regions.

### KV Storage Issues

1. **Verify KV namespace IDs** in `wrangler.toml`
2. **Check bindings** are correct in Cloudflare dashboard
3. **Test KV access** in development mode

### Deployment Errors

**"Class WebSocketServer not found":**
- The worker needs Durable Objects migration
- This is handled automatically in `wrangler.toml`
- Make sure you're using the correct account

**"KV namespace not found":**
- Create the namespace first (see Step 1)
- Update the ID in `wrangler.toml`

**"Pages deployment failed":**
- Check build output directory is `dist`
- Verify `npm run build:ci` works locally in that package (runs tests + Vite)
- Check build logs in Cloudflare dashboard — Vitest or Playwright failures fail the deploy by design

**"Cannot find cwd: /opt/buildhome/repo/ … packages/usage-stats" (usage-stats):**
- The **Root directory** in Pages → Settings → Builds has stray whitespace (often a tab before `packages/usage-stats`). Clear the field and re-enter exactly `/` (repo root) or leave it blank.
- For **usage-stats**, prefer monorepo-root settings: root `/`, build `npm install && npm run build:ci -w usage-stats`, output `packages/usage-stats/dist`.
- Verify locally: `npm install && npm run build:ci -w usage-stats` from the repository root.

**"Rolldown failed to resolve import \"uuid\" from … shared-ui" (usage-stats):**
- `shared-ui` imports `uuid` in `utils/gameId.ts` and must declare it in [`packages/shared-ui/package.json`](packages/shared-ui/package.json) `dependencies`. A clean Pages install only installs declared workspace deps; other games may have masked the gap locally by hoisting their own `uuid` dependency.
- After fixing, commit the `package.json` and `package-lock.json` changes and retry the deployment.

## 📊 Monitoring

### Cloudflare Dashboard

Monitor your deployments:
1. **Workers**: https://dash.cloudflare.com/workers
   - View WebSocket worker analytics
   - Check Durable Objects usage
   - Monitor request rates

2. **Pages**: https://dash.cloudflare.com/pages
   - View game deployment history
   - Check build logs
   - Monitor traffic

### Logs

Real-time worker logs:
```bash
cd packages/multiplayer-framework/src/worker
npx wrangler tail
```

Filter logs:
```bash
npx wrangler tail --status error
```

## 🔐 Security Notes

1. **CORS**: The worker allows all origins (`*`) by default. For production, consider restricting this in `worker/index.ts`:
   ```typescript
   const CORS_HEADERS = {
    'Access-Control-Allow-Origin': 'https://world-conflict.barrybecker4.org',
     // ...
   };
   ```

2. **Rate Limiting**: Consider adding rate limiting to the worker for production use

3. **KV Data**: Game data is stored in KV. Consider:
   - Regular backups
   - Data cleanup for old games
   - Privacy considerations for player data

## 💡 Production Best Practices

1. **Use Custom Domains**: Prefer `*.barrybecker4.org` custom domains; keep Bulk Redirects from legacy `*.pages.dev` hostnames (see above)
2. **Enable Analytics**: Monitor usage and performance
3. **Set up Alerts**: Configure notifications for errors
4. **Regular Deploys**: Keep dependencies updated
5. **Monitor Costs**: Check Durable Objects and KV usage

## 🔗 Useful Links

- [Cloudflare Workers Docs](https://developers.cloudflare.com/workers/)
- [Durable Objects Docs](https://developers.cloudflare.com/durable-objects/)
- [Cloudflare Pages Docs](https://developers.cloudflare.com/pages/)
- [Wrangler CLI Docs](https://developers.cloudflare.com/workers/wrangler/)
