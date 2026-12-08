# End-to-end (Playwright) testing

Smoke E2E tests guard shared multiplayer code and per-game lobby → play flows across all games.

## Packages with smoke tests

| Package | Port (local) | Notes |
|---------|----------------|-------|
| world-conflict | 5173 | Deep multi-human suites: `npm run test:e2e:deep -w world-conflict` |
| galactic-conflict | 5173 | |
| galactopoly | 5174 (Playwright/E2E via `dev:wrangler`) | |
| into-the-singularity | 5173 | |
| fermi-showdown | 5173 | |
| quantum-tic-tac-toe | 5175 | |
| boggle | 5181 | Word Shake in production (`word-shake.barrybecker4.org`) |
| babble | 5185 | Scrabble-inspired word placement |
| sudoku-race | 5183 | |
| matchwise | 5184 | Pattern-matching card race |
| depths-and-dragons | 5177 | Requires session worker + auth; see package README. **Not** in production smoke matrix. |
| tank-battle | 5178 | |
| capablanca-shogi | 5179 | Requires `dev:wrangler` (KV) |
| tic-tac-toe | 5174 | Requires `dev:wrangler` (KV) |
| code-cracker | 5193 | Requires `dev:wrangler` (KV); host Start (no auto-start) |
| q-day | 5194 | Requires `dev:wrangler` (KV); toy PQ signatures; co-op auto-start when seats fill |
| space-war | 5182 | |
| splash | 5189 | MLS-MPM fluid arena (room 8796) |
| snake | 5187 | |
| warfront | 5186 | |
| web-hockey | 5188 | |

Excluded from smoke coverage: none for local smoke (tic-tac-toe included). **mastery-quest** and **depths-and-dragons** are omitted from the **production** smoke matrix (LLM cost / open-ended).

Games with **concurrent lobby join** E2E (`test:e2e:concurrent`): boggle, fermi-showdown, tank-battle, space-war, galactic-conflict, into-the-singularity, depths-and-dragons. These use server-side auto-assign + retry when several players join at once.

Games with **waiting room sync** E2E (`test:e2e:waiting-room`): babble, boggle, capablanca-shogi, depths-and-dragons, fermi-showdown, galactic-conflict, galactopoly, into-the-singularity, code-cracker, matchwise, q-day, quantum-tic-tac-toe, space-war, splash, sudoku-race, tank-battle, tic-tac-toe, world-conflict. Shared scenarios live in [`e2e-shared/helpers/waitingRoomSync.ts`](../packages/e2e-shared/src/helpers/waitingRoomSync.ts) (tag `@waiting-room`).

### Waiting room sync scenarios (all games using `defineWaitingRoomSyncTests`)

Each game wires create/join helpers through a small adapter. The shared suite runs:

1. **Host sees joiner** — creator waiting room lists the joiner within ~2s (WebSocket + poll fallback).
2. **Joiner sees host** — second player's waiting room lists the creator.
3. **Auto-start for both** — when only human slots remain and the last one joins, **both** creator and joiner reach `data-testid="game-interface"`.
4. **Partial fill stays waiting** (games with multiple open slots) — after one join, host and joiner stay in the waiting room and do not show “All players ready”.
5. **Lobby roster sync** (games with `hasLobby: true`) — a third browser in the open-games lobby sees fewer join buttons or the joiner's name within ~2s.

Per-game files: `packages/<game>/tests/e2e/waiting-room-sync.spec.ts`.

## Shared infrastructure

- [`packages/e2e-shared`](packages/e2e-shared) — Playwright config factory, fixtures, navigation/API helpers
- Each game starts **Vite** + **multiplayer WebSocket worker** (8787) via `createPlaywrightConfig`
- Games using KV locally use `dev:wrangler` in Playwright config (galactopoly, capablanca-shogi, tic-tac-toe, etc.)
- Depths also starts the **session worker** (8788) with stub LLM and `wrangler dev --local` (no Cloudflare API token; AI binding is unused in stub mode)

## Commands

```bash
# Install browsers once
npx playwright install chromium

# Build framework (required before E2E)
npm run build -w multiplayer-framework

# All workspace smoke tests
npm run test:e2e:smoke

# All workspace smoke tests run one package at a time (avoids port 8787 conflicts)
# Root `test:e2e:smoke` uses scripts/run-workspace-script-sequentially.mjs

# Single game smoke
npm run test:e2e:smoke -w fermi-showdown

# All waiting room sync tests (every game that defines test:e2e:waiting-room)
# Runs one package at a time so only one suite binds the WebSocket worker (8787).
npm run test:e2e:waiting-room

# Single game waiting room suite
npm run test:e2e:waiting-room -w galactopoly
npm run test:e2e:waiting-room -w capablanca-shogi
npm run test:e2e:waiting-room -w tic-tac-toe

# Run only @waiting-room-tagged tests in one game (same as above; tag is on the describe block)
npm run test:e2e:waiting-room -w world-conflict

# Headed / debug (example)
npm run test:e2e:headed -w galactopoly -- waiting-room-sync

# Reuse already-running dev servers (faster local iteration)
E2E_REUSE_SERVERS=true npm run test:e2e:waiting-room -w galactopoly

# Concurrent lobby join (single-join / auto-assign games)
npm run test:e2e:concurrent
npm run test:e2e:concurrent -w boggle

# Full E2E suite for a game (smoke + deep tests)
npm run test:e2e -w world-conflict
```

## Production smoke (catalog games)

Runs existing `@smoke` suites against live `*.barrybecker4.org` hosts listed in [`scripts/prod-e2e-games.json`](../scripts/prod-e2e-games.json) (16 catalog games; excludes Depths & Dragons and Mastery Quest).

### Prerequisites

1. Deploy builds that include `DELETE /api/e2e/cleanup` (Phase 1).
2. Set the **same** `E2E_CLEANUP_SECRET` on each catalog Pages project (Production), and export it locally.
3. Chromium: `npx playwright install chromium`

Without the secret, smoke still runs but created games are left in KV/DO storage.

### Commands

```bash
export E2E_CLEANUP_SECRET='your-long-secret'

# All catalog games (sequential)
npm run test:e2e:prod:smoke

# Limited parallel (2 packages at a time)
PRODE2E_CONCURRENCY=2 npm run test:e2e:prod:smoke

# Single game
npm run test:e2e:prod:smoke:one -- fermi-showdown
# or
npm run test:e2e:prod:smoke -w fermi-showdown

# Override URL (e.g. preview deploy)
BASE_URL=https://<preview>.pages.dev npm run test:e2e:prod:smoke -w warfront
```

Reports write to `reports/prod-e2e/<timestamp>/summary.md` (and per-package Playwright HTML/JSON under that folder).

Cleanup uses `DELETE /api/e2e/cleanup` with header `x-e2e-cleanup-secret`. The route returns 404 when the secret is unset on the server.

## Production playthrough (short finishes)

Short human+AI / solo playthroughs to a real end-state (winner, results, game-over). Same allowlist and cleanup as production smoke. Packages without a playthrough script (warfront, into-the-singularity, babble) are skipped by the runner.

| Tier | Games | How it finishes |
|------|-------|-----------------|
| A | fermi-showdown, matchwise, boggle, quantum-tic-tac-toe, snake, tank-battle, space-war, web-hockey | Solo / human+AI, short settings |
| B | galactic-conflict, sudoku-race, capablanca-shogi | 1-minute timer, 4×4 grid, or resign |
| C | world-conflict, galactopoly | 3-turn limit, or bankruptcy |
| D | warfront, into-the-singularity, babble | Smoke-only this phase |

```bash
export E2E_CLEANUP_SECRET='your-long-secret'

# All playthroughs (Tier D skipped)
npm run test:e2e:prod:playthrough

# Limited parallel
PRODE2E_CONCURRENCY=2 npm run test:e2e:prod:playthrough

# Single game
npm run test:e2e:prod:playthrough:one -- matchwise
# or
npm run test:e2e:prod:playthrough -w fermi-showdown

# Smoke then playthrough for one package
npm run test:e2e:prod:smoke -w tank-battle && npm run test:e2e:prod:playthrough -w tank-battle
```

## Local prerequisites

1. **WebSocket worker** — Playwright starts it automatically on port 8787. If you run games manually, use `npm run dev:websocket` from the repo root.
2. **KV-backed games** — Playwright uses each package's `dev:wrangler` script (no separate terminal needed unless `E2E_REUSE_SERVERS=true`).
3. **Depths & Dragons waiting-room tests** — need `E2E_DND_HOST_EMAIL` and `SESSION_SIGNING_SECRET` in the environment (see CI secrets below).

## CI

- [`.github/workflows/e2e-smoke.yml`](.github/workflows/e2e-smoke.yml) — smoke matrix (manual trigger only)
- [`.github/workflows/e2e-waiting-room.yml`](.github/workflows/e2e-waiting-room.yml) — waiting room sync matrix (manual trigger only)
- **Triggering E2E workflows**: Go to the Actions tab, select the workflow, click 'Run workflow', choose a branch and optionally select a specific game package. Or use the CLI: `gh workflow run e2e-smoke.yml --ref <branch>` or `gh workflow run e2e-waiting-room.yml --ref <branch>`.
- **Cloudflare Pages deploy builds** — [`scripts/pages-build.mjs`](../scripts/pages-build.mjs) runs Vitest on `CF_PAGES=1`, but **skips Playwright** (wrangler-based E2E is unreliable in the Pages build VM). Browser E2E gates are manual GitHub Actions smoke/waiting-room workflows, or local `npm run build:ci` / `VERIFY_BUILD=1` (without `CF_PAGES`). See [DEPLOYMENT.md](../DEPLOYMENT.md#deploy-build-test-gates).

GitHub secrets / Pages env vars for Depths auth:

| Secret / env var | Purpose |
|--------|---------|
| `E2E_DND_HOST_EMAIL` | Allowlisted host email |
| `SESSION_SIGNING_SECRET` | Session cookie signing (32+ chars) |

Set the same two variables on the **depths-and-dragons** Pages project (Production + Preview), or waiting-room E2E will fail the deploy build.

## Adding a new game

1. Add `e2e-shared` devDependency and `playwright.config.ts` using `createPlaywrightConfig`
2. Add `tests/e2e/smoke.spec.ts` (create via API, join, assert `game-interface`)
3. Add `data-testid="waiting-room"` and `data-testid="game-interface"` on game views
4. Add `tests/e2e/waiting-room-sync.spec.ts` using `defineWaitingRoomSyncTests` from `e2e-shared/helpers/waitingRoomSync`
5. Add `test:e2e:smoke` and `test:e2e:waiting-room` scripts and matrix entries in CI where applicable
