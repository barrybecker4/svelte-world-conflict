# Depths & Dragons E2E tests

Smoke tests use three local servers (started automatically by Playwright):

1. **Pages app** — `dev:wrangler:e2e` on port **5177** (dist-only wrangler; global setup runs `npm run build:server` so `dist/` exists before Playwright waits on `/`). Cloudflare Pages deploy builds skip Playwright (`CF_PAGES=1`); use this stack for local `build:ci` / GitHub Actions.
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

On Cloudflare, `CF_PAGES=1` skips Playwright E2E (unit tests + `vite build` only). Locally, `build:ci` still runs E2E:

```bash
# Closest to what Pages runs now (unit tests + vite; E2E skipped if you also set CF_PAGES=1)
CF_PAGES=1 npm run build:ci -w depths-and-dragons

# Full local gate including smoke + waiting-room:
npm run build:ci -w depths-and-dragons

# Only smoke:
CI=true npm run test:e2e:smoke -w depths-and-dragons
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
