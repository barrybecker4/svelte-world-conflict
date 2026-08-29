# Account platform

Optional cross-game identity for players and hosts: a verified email, a public **Display Name**, and marketing consent. Guests play without an account. Auth UI and profile live at `account.barrybecker4.org`; game packages may recognize the same **SSO Session**.

Decisions: [ADR 0016](../../docs/adr/0016-platform-player-accounts.md). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

## Language

**Platform Account**:
A verified email identity shared across game packages and the account app; stored once and referenced by id when a browser holds an **SSO Session**.
_Avoid_: user profile (generic), login (the action), Host (hosting entitlement is separate)

**Display Name**:
The public name on a **Platform Account**, shown in lobbies and optional stats; never the account email.
_Avoid_: username, handle, player name (when you mean the in-game seat label for a **Guest**)

**Guest**:
A participant who plays without a **Platform Account**; may still choose a local in-game name for that browser or seat.
_Avoid_: anonymous user, unauthenticated player (jargon)

**Newsletter Opt-In**:
Explicit marketing consent on a **Platform Account** to receive product updates; independent of creating the account or receiving transactional mail (magic links).
_Avoid_: subscribed (ambiguous), mailing list signup (when you mean the consent flag)

**SSO Session**:
A signed browser session for a **Platform Account** that game subdomains under `barrybecker4.org` can read so the player need not sign in per game.
_Avoid_: cookie (implementation), auth token (generic), Host session (entitlement-only wording)

**Play Activity**:
Per-account counters of games started and completed while signed in (stored in AUTH_KV, shown on the account profile); never includes email and does not reverse-lookup admin daily stats.
_Avoid_: usage-stats (admin dashboard), achievements store (milestones are derived from these counters)
