---
status: accepted
---

# Platform player accounts at account.barrybecker4.org

Players today identify with per-browser localStorage names. Magic-link auth exists only for hosting (Depths & Dragons, Mastery Quest) with host-only cookies. We want optional registration for persistent **Display Names**, newsletter opt-in, registered perks, better usage tracking, and cross-game SSO — without requiring login to play.

## Decision

1. Ship a platform auth app on `account.barrybecker4.org` that owns login, verify, profile, newsletter consent, and logout.
2. Issue one SSO session cookie (`bb4_auth_session`, `Domain=.barrybecker4.org`) so all `*.barrybecker4.org` games can resolve the same **Platform Account** from shared `AUTH_KV` and `SESSION_SIGNING_SECRET`.
3. Extend the account record with display name and newsletter opt-in (marketing consent separate from creating an account).
4. Sync newsletter opt-in/out to Resend Audiences; keep magic-link mail on Resend transactional send.
5. **Guests** remain first-class; registration unlocks perks and never gates basic play.
6. In-game lobbies show **Display Name** (never email); usage-stats may show display name / user id; email only in admin contexts.

## Considered options

- **Per-game accounts** — rejected; fragments identity and newsletter lists across packages.
- **Google Groups / third-party ESP for mail** — rejected; Resend is already integrated for transactional mail.
- **Host-only cookies remaining the SSO model** — rejected; they cannot span `*.barrybecker4.org`.

## Consequences

- Migrated Depths & Mastery Quest from host-only cookies via dual-read, then cutover to `bb4_auth_session` (Phase 2).
- Games that recognize SSO need `AUTH_KV` + the shared signing secret (thin hooks; login UI lives on the account app).
- Privacy policy covers player accounts and marketing consent ([PRIVACY_POLICY.md](../../PRIVACY_POLICY.md)).
- The public catalog (`barrybecker4.org/multiplayer-games/`) only deep-links; it does not host auth.
- Glossary: [packages/account-platform/CONTEXT.md](../../packages/account-platform/CONTEXT.md). Pilot in-game adoption: Galactic Conflict.
- Phase 4: daily stats may record platform `userId` + display name; usage-stats never shows email. First registered perk on Galactic Conflict is Expert AI. Newsletter broadcasts use the Resend dashboard against the synced Audience (unsubscribe verified manually).
- Phase 5: `PlatformAuthChip` in shared-ui; thin SSO on all multiplayer games (AUTH_KV + matching `SESSION_SIGNING_SECRET` + chip / display-name prefill / optional Play Activity); **Play Activity** + derived milestones on the account profile; invites remain lobby share links; launch notify reuses newsletter opt-in.
