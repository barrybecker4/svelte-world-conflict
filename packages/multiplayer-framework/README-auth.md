# Auth and paywall (multiplayer-framework)

Reusable magic-link authentication and Stripe billing for game packages.

## Storage

Use a dedicated **`AUTH_KV`** binding (not per-game `DND_KV`). Keys use the `auth:` prefix (see `AuthStorage.ts`).

## Server exports (`multiplayer-framework/server`)

- `handleRequestMagicLink`, `handleVerifyMagicLink`, `handleLogout`, `getAuthContext`
- `handleCheckout`, `handleStripeWebhook`, `handleBillingPortal`
- `requireActiveEntitlement`, `isEntitlementActive`, `parseAuthConfigFromEnv`

## Adopting in a game

1. Add `AUTH_KV` to Pages and any Workers that gate LLM/costly paths.
2. Copy thin routes from `depths-and-dragons` (`api/auth/*`, `api/billing/*`, `auth/verify`).
3. Add `hooks.server.ts` calling `getAuthContext`.
4. Compose `LoginForm`, `AccountPanel`, `HostSignInPrompt` from `shared-ui`.

## Environment

See root `.env.example` (`SESSION_SIGNING_SECRET`, `RESEND_API_KEY`, `AUTH_APP_BASE_URL`, Stripe vars).
