# Account platform (`account.barrybecker4.org`)

Optional guest-first **Platform Accounts** for multiplayer games: magic-link sign-in, display name, and newsletter opt-in (Resend Audiences). Guests always play without signing in.

Glossary: [CONTEXT.md](./CONTEXT.md). Decision: [ADR 0016](../../docs/adr/0016-platform-player-accounts.md).

## Local development

```bash
# From repo root — requires SESSION_SIGNING_SECRET in .dev.vars
npm install
npm run build -w multiplayer-framework
npm run dev:wrangler -w account-platform
```

Open `http://localhost:5191` (wrangler proxy). Vite alone is on `5190` without KV.

## Production env (Pages)

| Variable | Purpose |
| --- | --- |
| `SESSION_SIGNING_SECRET` | Shared with Depths / Mastery Quest (same AUTH_KV users) |
| `AUTH_KV` | Binding to shared namespace `f78b2e9e…` |
| `RESEND_API_KEY` | Magic links + audience sync |
| `AUTH_FROM_EMAIL` | From address for magic links |
| `RESEND_AUDIENCE_ID` | Resend Audience for newsletter contacts |
| `AUTH_APP_BASE_URL` | `https://account.barrybecker4.org` |
| `AUTH_COOKIE_DOMAIN` | `.barrybecker4.org` (SSO across game subdomains) |
| `AUTH_COOKIE_NAME` | Optional; default `bb4_auth_session` |

Depths & Mastery Quest host sign-in redirects here (Phase 2). After magic-link verify, `next` returns the player to the game origin with the shared session cookie.

## Magic-link email troubleshooting

Production needs both:

1. **Secret** `RESEND_API_KEY` — `npx wrangler pages secret put RESEND_API_KEY --project-name=account-platform`
2. **Var** `AUTH_FROM_EMAIL=noreply@barrybecker4.org` (in `wrangler.toml`) on a **verified Resend domain**

If the UI says “check your inbox” but nothing arrives:

1. Spam/junk for `noreply@barrybecker4.org`
2. [Resend → Emails](https://resend.com/emails) — look for Delivered / Bounced / Delayed
3. [Resend → Domains](https://resend.com/domains) — `barrybecker4.org` must show DKIM/SPF verified (not “pending”)
4. Rate limit: 5 requests per email per hour (`Too many requests`)

Without a verified domain, Resend only delivers to the account owner’s email.

## Deploy

1. Create Cloudflare Pages project `account-platform` (watch path `packages/account-platform/**` + framework/shared-ui).
2. Bind production `AUTH_KV` to the shared auth namespace.
3. Attach custom domain `account.barrybecker4.org`.
4. Set secrets/vars above (including `AUTH_COOKIE_DOMAIN`).

```bash
npm run deploy -w account-platform
```
