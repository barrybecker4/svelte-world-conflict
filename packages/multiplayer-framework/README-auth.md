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

Prefer the shared app at [`packages/account-platform`](../account-platform) (`account.barrybecker4.org`) for login/profile. Games that only need to *recognize* SSO bind `AUTH_KV` + `SESSION_SIGNING_SECRET` and call `getAuthContext` (Phase 2+). Hosting entitlement (Depths / Mastery Quest) can keep thin local routes until cookie cutover.

SSO cookie: `bb4_auth_session` with optional `AUTH_COOKIE_DOMAIN=.barrybecker4.org`.

## Adopting host auth in a game (legacy thin routes)

1. Add `AUTH_KV` to Pages and any Workers that gate LLM/costly paths.
2. Copy thin routes from `depths-and-dragons` (`api/auth/*`, `api/billing/*`, `auth/verify`).
3. Add `hooks.server.ts` calling `getAuthContext`.
4. Compose `LoginForm`, `AccountPanel`, `HostSignInPrompt` from `shared-ui`.

## Environment

See root `.env.example` (`SESSION_SIGNING_SECRET`, `RESEND_API_KEY`, `RESEND_AUDIENCE_ID`, `AUTH_APP_BASE_URL`, `AUTH_COOKIE_DOMAIN`, Stripe vars). ADR: [0016-platform-player-accounts](../../docs/adr/0016-platform-player-accounts.md).
