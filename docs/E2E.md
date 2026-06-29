# End-to-end (Playwright) testing

Smoke E2E tests guard shared multiplayer code and per-game lobby → play flows across all games.

## Packages with smoke tests

| Package | Port (local) | Notes |
|---------|----------------|-------|
| world-conflict | 5173 | Deep multi-human suites: `npm run test:e2e:deep -w world-conflict` |
| galactic-conflict | 5173 | |
| galactopoly | 5173 | Production smoke: `npm run test:e2e:prod -w galactopoly` |
| into-the-singularity | 5173 | |
| fermi-showdown | 5173 | |
| quantum-tic-tac-toe | 5175 | |
| boggle | 5181 | |
| depths-and-dragons | 5177 | Requires session worker + auth; see package README |
| tank-battle | 5178 | |

Excluded from smoke coverage: **tic-tac-toe**.

## Shared infrastructure

- [`packages/e2e-shared`](packages/e2e-shared) — Playwright config factory, fixtures, navigation/API helpers
- Each game starts **Vite** + **multiplayer WebSocket worker** (8787) via `createPlaywrightConfig`
- Depths also starts the **session worker** (8788) with stub LLM

## Commands

```bash
# Install browsers once
npx playwright install chromium

# Build framework (required before E2E)
npm run build -w multiplayer-framework

# All workspace smoke tests
npm run test:e2e:smoke

# Single game
npm run test:e2e:smoke -w fermi-showdown

# Full E2E suite for a game (smoke + deep tests)
npm run test:e2e -w world-conflict
```

## CI

Workflow [`.github/workflows/e2e-smoke.yml`](.github/workflows/e2e-smoke.yml) runs a **7-game matrix** when shared code or any covered game changes.

GitHub secrets for Depths auth:

| Secret | Purpose |
|--------|---------|
| `E2E_DND_HOST_EMAIL` | Allowlisted host email |
| `SESSION_SIGNING_SECRET` | Session cookie signing (32+ chars) |

## Adding a new game

1. Add `e2e-shared` devDependency and `playwright.config.ts` using `createPlaywrightConfig`
2. Add `tests/e2e/smoke.spec.ts` (create via API, join, assert `game-interface`)
3. Add `data-testid="waiting-room"` and `data-testid="game-interface"` on game views
4. Add `test:e2e:smoke` script and matrix entry in CI
