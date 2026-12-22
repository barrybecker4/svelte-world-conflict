# Account platform (`account.barrybecker4.org`)

Optional guest-first **Platform Accounts** for multiplayer games: magic-link sign-in, display name, and newsletter opt-in (Resend Audiences). Guests always play without signing in.

Glossary: [CONTEXT.md](./CONTEXT.md). Decision: [ADR 0016](../../docs/adr/0016-platform-player-accounts.md).

## Local development

**Required alongside Depths & Dragons / Mastery Quest (and other SSO games)** when testing host sign-in or Configure locally. Those apps redirect to this server; if it is not running, the browser shows `ERR_CONNECTION_REFUSED` on port `5191`.

`dev:wrangler` starts Wrangler from `dev-proxy/` so it proxies Vite on port 5190. The project `wrangler.toml` sets `pages_build_output_dir`, and `pages dev` then ignores `--proxy` and serves `dist`. Without a build, `/login` is a blank 404. The interactive Wrangler session is off so the process still starts in terminals that do not support raw mode.

```bash
# From repo root — requires SESSION_SIGNING_SECRET in .dev.vars
npm install
npm run build -w multiplayer-framework
# Symlink once: ln -sf ../../.dev.vars packages/account-platform/.dev.vars
npm run dev:wrangler -w account-platform
```

Open `http://localhost:5191` (wrangler proxy). Vite alone is on `5190` without KV.

Local `AUTH_KV` persists under repo-root `.wrangler/local-sso` (same path as Depths / Mastery Quest wrangler scripts) so a session created here is visible to those games.

## Production env (Pages)

| Variable                 | Purpose                                                 |
| ------------------------ | ------------------------------------------------------- |
| `SESSION_SIGNING_SECRET` | Shared with Depths / Mastery Quest (same AUTH_KV users) |
| `AUTH_KV`                | Binding to shared namespace `f78b2e9e…`                 |
| `RESEND_API_KEY`         | Magic links + audience sync                             |
| `AUTH_FROM_EMAIL`        | From address for magic links                            |
| `RESEND_AUDIENCE_ID`     | Resend Audience for newsletter contacts                 |
| `AUTH_APP_BASE_URL`      | `https://account.barrybecker4.org`                      |
| `AUTH_COOKIE_DOMAIN`     | `.barrybecker4.org` (SSO across game subdomains)        |
| `AUTH_COOKIE_NAME`       | Optional; default `bb4_auth_session`                    |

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

## Newsletter campaigns (Resend dashboard)

Opt-in contacts sync to the Resend Audience (`RESEND_AUDIENCE_ID`). There is **no in-app broadcast sender** — first (and ongoing) campaigns are sent from the Resend UI:

1. Open [Resend → Audiences](https://resend.com/audiences) and confirm contacts match opted-in accounts.
2. Create a broadcast / campaign to that audience (From: a verified `barrybecker4.org` address).
3. After send, confirm unsubscribe: use Resend’s unsubscribe link (or opt out on `/profile`) and verify the contact leaves the audience / `newsletterOptInAt` clears on next sync.
4. Do not invent a custom ESP path; transactional magic links stay on the existing Resend send API.

Never put raw email addresses in public usage-stats or in-game lobbies — display names only.

## List registered accounts

There is no admin UI. From the repo root, with Wrangler logged in:

```bash
npm run list:accounts
npm run --silent list:accounts -- --json
npm run list:accounts -- --local
```

The command reads `auth:user:*` from shared `AUTH_KV` and prints email, display name, verification, and newsletter opt-in. It defaults to production (`--remote`) because Wrangler KV commands otherwise read local storage. Output includes emails; keep it private.
