---
status: accepted
---

# Shared rematch via sibling game + arrival lobby

End-of-game **Rematch** must reuse seats and create-time options without forcing players through the configure screen. Reusing `POST /api/game/new` would auto-start arena/Galactic games when no Open slots remain, so other humans would miss the lobby. Rematch therefore creates a **sibling** game linked by `rematchGameId` on the COMPLETED source, keeps multi-human rematches `PENDING` until each human **arrives** (or the host starts early), and shares that protocol in `multiplayer-framework` (`createRematchRouteKit`) plus `shared-ui` actions. Arena rematch also accepts `ACTIVE` sources whose `gameState.phase` is already `finished` (clients see the overlay before Pages status flips to COMPLETED) and promotes them. Party rematch (Word Shake) likewise accepts `ACTIVE` sources whose play phase is already `RESULTS` via `getPlayPhase`. Peers still on the completed source must stay subscribed (`useWaitingRoomSync` enabled through COMPLETED) so `rematchGameId` can flip **Join rematch**. Arena rematches seat only the initiator and leave other human seats **Open** so the sibling is listed in the open-games lobby when a peer goes Home instead of Rematch.

## Considered options

- **Client `POST /new` with reconstructed slots** — rejected for multi-human: create paths go ACTIVE when the roster has no Open seats.
- **Per-game copy of Matchwise rematch** — rejected; ten games would diverge.

## Consequences

- Games inject only `createRematchRecord` + activate/notify adapters; HTTP OCC, idempotent linking, and arrival auto-start live in the framework.
- Glossary: [packages/multiplayer-framework/CONTEXT.md](../../packages/multiplayer-framework/CONTEXT.md) **Rematch**.
