# Depths & Dragons E2E tests

Smoke tests use three local servers (started automatically by Playwright):

1. **Pages app** — `dev:wrangler:e2e` on port **5177** (wrangler serves `dist` from `build:server`; no Vite proxy — avoids CF CI 404s when the proxy target never becomes ready)
2. **Multiplayer worker** — port **8787**
3. **Session worker** — `dev:depths-session:e2e` on port **8788** (stub LLM via wrangler `--var`, not `.dev.vars`)

Auth seeding uses `POST /api/e2e/setup-auth` on **5177** (same wrangler `AUTH_KV` as game APIs). `E2E_TEST_MODE=true` is merged into `.dev.vars` by global setup.

## Prerequisites

```bash
npm install
npx playwright install chromium
npm run build -w multiplayer-framework
```

## Local run

```bash
npm run test:e2e:smoke -w depths-and-dragons
```

### Match Cloudflare Pages (`build:ci`)

Pages runs Vitest, then Playwright smoke + waiting-room, then `vite build`. Locally:

```bash
# Full gate (same as CF) — needs Chromium + SESSION_SIGNING_SECRET / E2E_DND_HOST_EMAIL for waiting-room
npm run build:ci -w depths-and-dragons

# Only the step that is failing on CF right now:
CI=true npm run test:e2e:smoke -w depths-and-dragons

# Fast sanity: after build:server, wrangler must return 200 on /
cd packages/depths-and-dragons
npm run build:server
npm run dev:wrangler:e2e
# other terminal: curl -sI http://127.0.0.1:5177/   # expect HTTP/1.1 200
```

`tests/e2e/global-setup.ts` merges auth E2E keys into `.dev.vars` and `worker/.dev.vars`, strips any stale `E2E_STUB_LLM` / `DND_SKIP_BEAT_PLAN` from the session worker `.dev.vars`, and runs `npm run build:server` (`vite build` only) before servers start. It must not call `npm run build` / `build:ci`, which re-enter Pages verify gates under `CF_PAGES=1`.

Optional overrides:

```bash
E2E_DND_HOST_EMAIL=you@example.com \
SESSION_SIGNING_SECRET=your-32-char-min-secret \
npm run test:e2e:smoke -w depths-and-dragons
```

## CI secrets

| Secret                   | Purpose                                                   |
| ------------------------ | --------------------------------------------------------- |
| `E2E_DND_HOST_EMAIL`     | Allowlisted host email for game creation                  |
| `SESSION_SIGNING_SECRET` | Signs `dnd_auth_session` cookie via `/api/e2e/setup-auth` |

The setup-auth route only responds when `E2E_TEST_MODE=true` (merged into `.dev.vars` by global setup; loaded by wrangler pages dev locally).

## Smoke coverage

- Authenticated host creates a solo game, session connects, player sends one chat line
- Two-player join sync (guest join does not require auth)
