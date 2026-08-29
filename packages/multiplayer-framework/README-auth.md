# Auth and paywall (multiplayer-framework)

Reusable magic-link authentication, platform profile (display name / newsletter), and Stripe billing for game packages.

## Storage

Use a dedicated **`AUTH_KV`** binding (not per-game game KV). Keys use the `auth:` prefix (see `AuthStorage.ts`).

## Server exports (`multiplayer-framework/server`)

- `handleRequestMagicLink`, `handleVerifyMagicLink`, `handleLogout`, `getAuthContext`
- `handleUpdateDisplayName`, `handleUpdateNewsletterOptIn`
- `createResendAudienceClient`, `resolveAuthRedirect`
- `handleCheckout`, `handleStripeWebhook`, `handleBillingPortal`
- `requireActiveEntitlement`, `isEntitlementActive`, `parseAuthConfigFromEnv`

## Platform account app

Prefer the shared app at [`packages/account-platform`](../account-platform) (`account.barrybecker4.org`) for login/profile. Games that only need to *recognize* SSO bind `AUTH_KV` + `SESSION_SIGNING_SECRET` and call `getAuthContext`.

**Phase 2 (Depths & Mastery Quest):** primary cookie is `bb4_auth_session` (dual-read still accepts `dnd_auth_session` / `mq_auth_session`). Host “Sign in” deep-links to the account app via `buildAccountPlatformLoginUrl` / `ACCOUNT_PLATFORM_URL`. Logout clears primary + legacy cookies (`appendSetCookieHeaders`).

**Phase 3 (Galactic Conflict pilot):** read-only SSO — bind `AUTH_KV`, resolve `getAuthContext` in `hooks.server.ts`, prefill lobby name from platform **Display Name**, show optional sign-in CTA. Play/join/host never requires an account.

**Phase 4 (tracking + perk):** Galactic Conflict daily stats store `userId` / registered display names (no email). Usage-stats shows registered display names (★) and registered user-day KPIs. First registered perk: **Expert** AI difficulty (guests keep easy/medium/hard). Newsletter campaigns: Resend dashboard only — see [account-platform README](../account-platform/README.md#newsletter-campaigns-resend-dashboard).

**Phase 5 (rollout + light community):** Shared-ui `PlatformAuthChip` deep-links to the account app. Thin AUTH_KV SSO (chip + display-name prefill + optional `userId` / Play Activity) on **all** multiplayer games in this monorepo (except usage-stats). First wave: Galactic Conflict, World Conflict, Sudoku Race, Snake, Matchwise. Remainder: Babble, Word Shake (`boggle`), Capablanca Shogi, Fermi Showdown, Galactopoly, Into the Singularity, Quantum Tic-Tac-Toe, Space War, Splash, Tank Battle, Tic-Tac-Toe, Warfront, Web Hockey. Account profile shows Play Activity counters, milestone badges, invite-link guidance, and newsletter-as-launch-notify copy. `SESSION_SIGNING_SECRET` must match account-platform on every SSO consumer (Pages only attaches secrets on a **new** deployment).

SSO cookie: `bb4_auth_session` with `AUTH_COOKIE_DOMAIN=.barrybecker4.org` in production (omit locally for host-only cookies).

Catalog deep-links (`barrybecker4.org/multiplayer-games/`) are outside this monorepo — point “Account” / “Sign in” at `https://account.barrybecker4.org/login?next=<absolute return URL>`.

## Adopting host auth in a game (legacy thin routes)

1. Add `AUTH_KV` to Pages and any Workers that gate LLM/costly paths.
2. Copy thin routes from `depths-and-dragons` (`api/auth/*`, `api/billing/*`, `auth/verify`).
3. Add `hooks.server.ts` calling `getAuthContext`.
4. Compose `LoginForm`, `AccountPanel`, `HostSignInPrompt` from `shared-ui`.

## Environment

See root `.env.example` (`SESSION_SIGNING_SECRET`, `RESEND_API_KEY`, `RESEND_AUDIENCE_ID`, `AUTH_APP_BASE_URL`, `AUTH_COOKIE_DOMAIN`, Stripe vars). ADR: [0016-platform-player-accounts](../../docs/adr/0016-platform-player-accounts.md).
