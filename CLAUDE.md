# CLAUDE.md

This file provides guidance to **Claude Code** and **Claude Design** when working in this repository. For UI work, treat [packages/shared-ui/DESIGN.md](packages/shared-ui/DESIGN.md) as the canonical design reference.

## Project Overview

This is a monorepo containing multiple multiplayer games built with SvelteKit and Cloudflare infrastructure. The centerpiece is a reusable **multiplayer-framework** that powers real-time multiplayer games through WebSockets and Cloudflare Durable Objects.

## Key Commands

### Development

```bash
# Install dependencies for all packages
npm install

# Start WebSocket worker and a specific game
npm run dev:full                                    # Start worker + default game
npm run dev:websocket                               # Start WebSocket worker only
npm run dev -w world-conflict                       # Start specific game (requires worker)
npm run dev -w galactic-conflict
npm run dev -w galactopoly
npm run dev -w into-the-singularity                 # WebSocket worker + Vite + Pages/KV + GameRoom (8791)
npm run dev:wrangler -w into-the-singularity        # Singularity stack only (no WebSocket worker on 8787)
npm run dev -w fermi-showdown
npm run dev -w sudoku-race                           # Multiplayer sudoku (port 5183)
npm run dev:wrangler -w code-cracker                  # Code Cracker (port 5193)
npm run dev:wrangler -w q-day                         # Q-Day toy PQ signatures (port 5194)
npm run dev:wrangler -w ethics-check                 # Ethics Check moral dilemmas (port 5195)
npm run dev:wrangler -w matchwise                     # Pattern-matching card race (port 5184)
npm run dev:wrangler -w babble                        # Scrabble-inspired word placement (port 5185)
npm run dev -w depths-and-dragons
npm run dev -w tank-battle
npm run dev -w warfront                              # SupCom-style land RTS (WS 8787 + Vite 5186 + room 8793)
npm run dev -w snake                                 # Multiplayer Snake (Vite 5187 + room worker 8794)
npm run dev -w web-hockey                            # Web Hockey puck arena (Vite 5188 + room worker 8795)
npm run dev -w splash                                # MLS-MPM fluid arena (Vite 5189 + room worker 8796)
npm run dev -w mastery-quest                         # Mastery Quest AI teaching game (port 5178)
npm run dev -w capablanca-shogi                      # Capablanca Shogi Chess (port 5179)
npm run dev:wrangler -w account-platform             # Platform Accounts SSO (port 5191; required for Depths/MQ host Configure)

# Alternative development with Cloudflare bindings
npm run dev:wrangler -w world-conflict              # Run with KV bindings
npm run dev:wrangler -w fermi-showdown              # Fermi Showdown with KV (port 5176)
npm run dev:wrangler -w depths-and-dragons          # Depths & Dragons (5e SRD) with KV (port 5177); also start account-platform
npm run dev:wrangler -w mastery-quest                # Mastery Quest with KV (port 5178); also start account-platform
npm run dev:mastery-quest-session                    # Mastery Quest session worker (LLM + WebSocket, port 8790)

# Shared UI component catalog (Storybook, port 6006)
npm run storybook -w shared-ui

# List Platform Accounts from AUTH_KV (emails; keep private)
npm run list:accounts
```

### Building and Deployment

```bash
# Build default deploy set (multiplayer-framework, world-conflict, fermi-showdown, depths-and-dragons)
npm run build

# Build specific packages
npm run build -w multiplayer-framework
npm run build -w world-conflict
npm run build -w fermi-showdown

# Deploy WebSocket worker (required first)
npm run deploy:worker

# Workers, then every Pages app via Wrangler Direct Upload
npm run deploy:all

# Deploy games
npm run deploy -w world-conflict
npm run deploy -w fermi-showdown
npm run deploy -w depths-and-dragons
npm run deploy:depths-session                        # Session worker (LLM + game WebSocket)
npm run deploy -w mastery-quest                       # Mastery Quest Pages app
npm run deploy:mastery-quest-session                  # Mastery Quest session worker
npm run deploy -w sudoku-race
npm run deploy -w code-cracker
npm run deploy -w q-day
npm run deploy -w ethics-check
npm run deploy -w matchwise
npm run deploy -w barricade
npm run deploy -w babble
npm run deploy -w tank-battle
npm run deploy -w warfront
npm run deploy -w snake
npm run deploy -w web-hockey
npm run deploy -w splash
npm run deploy:splash-room
```

For **fermi-showdown** production, create a Cloudflare KV namespace and set its id in [packages/fermi-showdown/wrangler.toml](packages/fermi-showdown/wrangler.toml) under `[env.production]` for `FERMI_SHOWDOWN_KV` (the repo uses a placeholder id until you replace it).

For **sudoku-race** production, create `SUDOKU_RACE_KV` and set its id in [packages/sudoku-race/wrangler.toml](packages/sudoku-race/wrangler.toml) under `[env.production]`. Connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](DEPLOYMENT.md).

For **barricade** production, create `BARRICADE_KV` and set its id in [packages/barricade/wrangler.toml](packages/barricade/wrangler.toml) under `[env.production]` (the repo uses a placeholder id until you replace it). Connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](DEPLOYMENT.md). There is no separate room worker; the shared WebSocket worker is already configured.

For **q-day** production, `Q_DAY_KV` is set in [packages/q-day/wrangler.toml](packages/q-day/wrangler.toml) under `[env.production]`. Connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](DEPLOYMENT.md) Step 1b3. There is no separate room worker; the shared WebSocket worker is already configured.

For **ethics-check** production, create `ETHICS_CHECK_KV` and set its id in [packages/ethics-check/wrangler.toml](packages/ethics-check/wrangler.toml) under `[env.production]` (the repo uses a placeholder id until you replace it). Connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](DEPLOYMENT.md). There is no separate room worker; the shared WebSocket worker is already configured.

For **matchwise** production, create `MATCHWISE_KV` and set its id in [packages/matchwise/wrangler.toml](packages/matchwise/wrangler.toml) under `[env.production]`. Connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](DEPLOYMENT.md).

For **babble** production, create `BABBLE_KV` and set its id in [packages/babble/wrangler.toml](packages/babble/wrangler.toml) under `[env.production]`. Connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](DEPLOYMENT.md).

For **warfront** production, create `WARFRONT_KV` and set its id in [packages/warfront/wrangler.toml](packages/warfront/wrangler.toml) under `[env.production]`. Deploy the room worker first (`npm run deploy:warfront-room`), then connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](DEPLOYMENT.md).

For **web-hockey** production, create `WEB_HOCKEY_KV` and set its id in [packages/web-hockey/wrangler.toml](packages/web-hockey/wrangler.toml) under `[env.production]`. Deploy the room worker first (`npm run deploy:web-hockey-room`), then connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](DEPLOYMENT.md).

For **splash** production, create `SPLASH_KV` and set its id in [packages/splash/wrangler.toml](packages/splash/wrangler.toml) under `[env.production]`. Deploy the room worker first (`npm run deploy:splash-room`), then connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](DEPLOYMENT.md).

### Code Quality

```bash
npm run format                                      # Format code with Prettier
npm run lint                                        # Lint with Prettier + ESLint
npm run check                                       # Type check all packages
npm run check -w world-conflict                     # Type check specific package
npm run check -w fermi-showdown
```

### Testing

```bash
npm test                                            # Run all tests
npm run test -w world-conflict                      # Run unit tests for specific package
npm run test -w fermi-showdown
npm test                                            # Run all unit tests (workspaces)
npm run test:e2e:smoke                              # Smoke E2E all 7 games (see docs/E2E.md)
npm run test:e2e:smoke -w fermi-showdown            # Smoke E2E one game
npm run test:e2e -w world-conflict                  # Run Playwright E2E tests
npm run test:e2e:multi -w world-conflict            # Run multi-player E2E tests
npm run test:e2e:headed -w world-conflict           # Run E2E tests with browser UI
```

Singularity timeline batch benchmarks (Into the Singularity): HTML + JSON under `reports/`

```bash
npm run simulate:singularity-report -w into-the-singularity -- --help
```

## Design system

Canonical design language: [packages/shared-ui/DESIGN.md](packages/shared-ui/DESIGN.md). Source of truth:

- Tokens: [packages/shared-ui/src/styles/tokens.css](packages/shared-ui/src/styles/tokens.css)
- Shared globals: [packages/shared-ui/src/styles/base.css](packages/shared-ui/src/styles/base.css)
- Components: `packages/shared-ui/src/components/` (exported from [packages/shared-ui/src/index.ts](packages/shared-ui/src/index.ts))

Each game imports tokens + base in its `src/app.css` and overrides `--game-accent-*` for per-game personality. Board/map/player colors stay in the game package.

**Non-negotiables** (details and inventories in DESIGN.md):

- Dark-first UI; Svelte 5 runes + snippets; Tailwind 4; no React
- Reuse `shared-ui` components before inventing new primitives
- Preserve Playwright `data-testid` attributes on interactive views
- Touch-friendly targets; visible `:focus-visible` rings (accent-colored)
- `shared-ui` is source-shared via Vite alias (no separate build step)

## Architecture

### Architecture decision records

Load-bearing decisions (not full specs) live in `docs/adr/` at the repo root. Depths & Dragons–specific decisions live in `packages/depths-and-dragons/docs/adr/`. Use these with `improve-codebase-architecture` and `grill-with-docs` so agents do not re-litigate settled choices.

### Domain glossaries

Ubiquitous language (what terms mean) lives in `CONTEXT.md` files, not in ADRs. Start from [CONTEXT-MAP.md](CONTEXT-MAP.md) for the platform and each game package. Update the relevant `CONTEXT.md` when introducing or renaming player-facing concepts.

### Monorepo Structure

- **multiplayer-framework/**: Reusable WebSocket framework with client, server, and worker components
- **game-search/**: Shared hook-based alpha–beta search (`MinimaxHooks`) for turn-based AI
- **shared-ui/**: Common Svelte components used across all games
- **world-conflict/**: Risk-like strategy game
- **galactic-conflict/**: Space-themed strategy game
- **galactopoly/**: Monopoly-inspired game
- **into-the-singularity/**: AI-themed strategy game
- **fermi-showdown/**: Fermi estimation party game (calibration scoring)
- **sudoku-race/**: Multiplayer competitive/collaborative sudoku (Norvig-style puzzles)
- **matchwise/**: Multiplayer pattern-matching card race (1–12 players; find triads where every trait is all alike or all different)
- **babble/**: Scrabble-inspired multiplayer word placement on a shared 15×15 board
- **tank-battle/**: Real-time neon tank arena combat (up to 6 players, human or AI) inspired by classic arcade tank games
- **warfront/**: Supreme Commander–inspired land RTS (1–6 FFA, streaming mass/energy, PixiJS camera, HQ elimination)
- **snake/**: Multiplayer continuous-heading Snake (1–6, AI seats, configurable arena, last-alive rounds)
- **web-hockey/**: Fast multiplayer puck table (2–6 players, rectangle/square/polygon boards, AI seats, DO-authoritative 30 Hz)
- **splash/**: MLS-MPM fluid arena (2–4 players, occupancy walls, steal-volume scoring, DO-authoritative 10 Hz)
- **capablanca-shogi/**: Capablanca Shogi Chess — hybrid game combining Shogi drops/capture-king rules with Capablanca pieces (Archbishop, Chancellor) on a 10×8 board; random back row (king between rooks, bishops opposite colors); client-side minimax AI (easy/medium/hard)
- **mastery-quest/**: Mastery Quest — AI teaching game where students race to mastery on configurable topics (LLM session worker + per-student adaptive instruction). **State updates are LLM-only:** see [packages/mastery-quest/AGENTS.md](packages/mastery-quest/AGENTS.md) — do not infer mastery from narrative text; update prompts instead.
- **mastery-quest-core/**: Pure types, mastery logic, curated topics, and visibility filters for Mastery Quest
- **depths-and-dragons/**: Depths & Dragons — unofficial 5e SRD multiplayer with AI game master (LLM session worker + SRD RAG). Production rules RAG requires local `packages/dnd-game-core/data/srd/raw/srd-5.2.md` plus `npm run ingest:srd`, `embed:srd`, and `upload:srd -w depths-and-dragons`. **State updates are LLM-only:** see [packages/depths-and-dragons/AGENTS.md](packages/depths-and-dragons/AGENTS.md) — do not infer HP, XP, map, or entity state from narrative with regex or string heuristics; improve bookkeeping prompts instead.
- **quantum-tic-tac-toe/**: Quantum marks and collapse (smoke E2E)
- **barricade/**: Two-player pawn race (walls and homes, port 5192)
- **code-cracker/**: Code Cracker — Master + Guessers race (port 5193)
- **q-day/**: Q-Day — toy post-quantum signature teaching game (port 5194); pure logic in `src/lib/core/`; no session worker
- **ethics-check/**: Ethics Check — moral-dilemma party game (2–12, port 5195); pure rules in `src/lib/core/`; two-human AI judge; no session worker
- **tic-tac-toe/**: Minimal grid template game
- **dnd-game-core/**: Pure rules, maps, and validated diff schemas for Depths & Dragons
- **e2e-shared/**: Shared Playwright config, fixtures, and helpers
- **usage-stats/**: Internal usage statistics app
- **account-platform/**: Platform Accounts at `account.barrybecker4.org` (magic-link, display name, newsletter). Locally: `npm run dev:wrangler -w account-platform` on port **5191** — required when testing Depths / Mastery Quest host Configure (SSO redirects here)

### Framework Components

- **client/**: WebSocket client with reconnection handling
- **server/**: Storage adapters (Cloudflare KV included)
- **worker/**: Cloudflare Durable Objects worker for WebSocket sessions
- **shared/**: Common types and utilities

### Game Architecture

Each game follows SvelteKit structure:

- `src/lib/`: Game logic, state management, and utilities
- `src/routes/`: SvelteKit pages and API routes
- `src/app.html`: Main HTML template
- `static/`: Static assets

## Technology Stack

- **Frontend**: SvelteKit 2.x, Svelte 5 (runes, snippets), TypeScript, TailwindCSS 4.x
- **UI sharing**: `shared-ui` imported via Vite alias to `packages/shared-ui/src` (compiled with each game; no separate build step)
- **Backend**: Cloudflare Workers, Durable Objects, KV storage
- **Testing**: Vitest (unit), Playwright (E2E)
- **Deployment**: Cloudflare Pages + Workers

## Development Workflow

1. **WebSocket Worker Required**: All games require the multiplayer-framework worker to be running
2. **Build Order**: multiplayer-framework must be built before games that depend on it
3. **Type Safety**: All packages use strict TypeScript configuration
4. **Code Style**: Enforced via Prettier (4 spaces, single quotes, no trailing commas)

## Coding Conventions

From `.clinerules` and `.claude-instructions.md`:

- Prefer simplicity and fast failure over complex workarounds
- Use small, single-purpose files, classes, and functions
- Minimal comments - avoid commenting obvious code
- Work towards generic, reusable multiplayer framework patterns
- No emojis in logs (interferes with IDE colors)

## Environment Configuration

### Required for Development

```bash
# .env file
VITE_LOG_LEVEL=DEBUG                               # Client logging
LOG_LEVEL=INFO                                     # Server logging
```

### Optional - Ad Monetization

```bash
VITE_ADSENSE_PUBLISHER_ID=ca-pub-XXXXXXXXXXXXXXXX  # AdSense publisher ID
VITE_ADSENSE_AD_UNIT_ID=1234567890                 # Ad unit ID
VITE_ADSENSE_ENABLED=true                          # Enable/disable ads
```

## Important Notes

- **Dependabot**: Weekly patch-only npm and GitHub Actions updates (see [`.github/dependabot.yml`](.github/dependabot.yml)). Minor/major upgrades are manual. E2E smoke/waiting-room workflows are manual-only to conserve Actions minutes; trigger them via the Actions tab → workflow → 'Run workflow' button, or `gh workflow run e2e-smoke.yml --ref <branch>` / `gh workflow run e2e-waiting-room.yml --ref <branch>`.
- **Workspace Commands**: Use `-w <package-name>` flag for package-specific operations
- **Worker Dependency**: Games won't function without the WebSocket worker running
- **Worker restart**: `wrangler dev` often hangs on Ctrl-C and may not exit. From another terminal run `npm run dev:websocket:restart` to kill the stuck worker and start a new one.
- **Worker OOM (local dev)**: Local `wrangler dev` runs all DOs in one process with in-memory storage and never evicts them. To avoid OOM when left running (e.g. overnight): (1) Game state lives in a **shared game-state DO** (singleton) keyed by gameId; when a game is completed or deleted, the app calls DELETE `/state?gameId=...` so old blobs are freed. (2) WebSocket/notify traffic is routed to a **single WebSocket DO** in local dev (not one DO per gameId), so WebSocket DO instances do not accumulate. If OOM still occurs (e.g. heap fragmentation), restart the worker periodically. If the worker has already crashed, set `ALLOW_KV_FALLBACK=true` so the app can save to KV when the worker is unreachable; restart the worker (`npm run dev:websocket` or `npm run dev:websocket:restart`) to restore real-time sync. Do not increase NODE_OPTIONS locally or you will hide memory issues.
- **License**: AGPL-3.0-only - network services must provide source code
- **Framework Focus**: Aim for generic, reusable multiplayer game patterns
