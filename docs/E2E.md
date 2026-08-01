# End-to-end (Playwright) testing

Smoke E2E tests guard shared multiplayer code and per-game lobby → play flows across all games.

## Packages with smoke tests

| Package | Port (local) | Notes |
|---------|----------------|-------|
| world-conflict | 5173 | Deep multi-human suites: `npm run test:e2e:deep -w world-conflict` |
| galactic-conflict | 5173 | |
| galactopoly | 5174 (Playwright/E2E via `dev:wrangler`) | Production smoke: `npm run test:e2e:prod -w galactopoly` |
| into-the-singularity | 5173 | |
| fermi-showdown | 5173 | |
| quantum-tic-tac-toe | 5175 | |
| boggle | 5181 | |
| babble | 5185 | Scrabble-inspired word placement |
| sudoku-race | 5183 | |
| matchwise | 5184 | Pattern-matching card race |
| depths-and-dragons | 5177 | Requires session worker + auth; see package README |
| tank-battle | 5178 | |
| capablanca-shogi | 5179 | Requires `dev:wrangler` (KV) |
| tic-tac-toe | 5174 | Requires `dev:wrangler` (KV) |
| space-war | 5182 | |

Excluded from smoke coverage: none (tic-tac-toe now has smoke + waiting-room suites). **mastery-quest** has smoke tests but no waiting-room suite (session-worker architecture).

Games with **concurrent lobby join** E2E (`test:e2e:concurrent`): boggle, fermi-showdown, tank-battle, space-war, galactic-conflict, into-the-singularity, depths-and-dragons. These use server-side auto-assign + retry when several players join at once.

Games with **waiting room sync** E2E (`test:e2e:waiting-room`): babble, boggle, capablanca-shogi, depths-and-dragons, fermi-showdown, galactic-conflict, galactopoly, into-the-singularity, matchwise, quantum-tic-tac-toe, space-war, sudoku-race, tank-battle, tic-tac-toe, world-conflict. Shared scenarios live in [`e2e-shared/helpers/waitingRoomSync.ts`](../packages/e2e-shared/src/helpers/waitingRoomSync.ts) (tag `@waiting-room`).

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
- Depths also starts the **session worker** (8788) with stub LLM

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

### Local prerequisites

1. **WebSocket worker** — Playwright starts it automatically on port 8787. If you run games manually, use `npm run dev:websocket` from the repo root.
2. **KV-backed games** — Playwright uses each package's `dev:wrangler` script (no separate terminal needed unless `E2E_REUSE_SERVERS=true`).
3. **Depths & Dragons waiting-room tests** — need `E2E_DND_HOST_EMAIL` and `SESSION_SIGNING_SECRET` in the environment (see CI secrets below).

## CI

- [`.github/workflows/e2e-smoke.yml`](.github/workflows/e2e-smoke.yml) — smoke matrix on shared/game changes
- [`.github/workflows/e2e-waiting-room.yml`](.github/workflows/e2e-waiting-room.yml) — waiting room sync matrix
- **Cloudflare Pages deploy builds** — [`scripts/pages-build.mjs`](../scripts/pages-build.mjs) runs Vitest on `CF_PAGES=1`, but **skips Playwright** (wrangler-based E2E is unreliable in the Pages build VM). Browser E2E gates are GitHub Actions smoke/waiting-room, or local `npm run build:ci` / `VERIFY_BUILD=1` (without `CF_PAGES`). See [DEPLOYMENT.md](../DEPLOYMENT.md#deploy-build-test-gates).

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
