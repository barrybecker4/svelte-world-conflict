# World Conflict action-sync

## Status

Accepted

## Context

World Conflict historically synced via full `gameUpdate` snapshots after each human end-turn batch and each AI step. That worked for turn-based play but duplicated large map state on every AI move and bundled battle replay metadata (`turnMoves`, `lastAttackSequence`) into KV records.

[Tank Battle action-sync (ADR 0005)](0005-action-sync-protocol.md) established the shared framework pattern: deterministic reducers, monotonic `actionSeq`, `gameAction` / `gameSnapshot` wire messages, and `createGameNotifier`.

World Conflict is turn-based and **Pages-authoritative** (no per-game room Durable Object). The existing shared WebSocket worker fans out `/notify` payloads.

## Decision

1. **Actions** (`packages/world-conflict/src/lib/game/actions/`): serializable union `armyMove`, `build`, `endTurn`. `reduceWorldConflict` delegates to existing commands for v1 determinism. Battle presentation attaches `presentation.attackSequence` on `armyMove` actions only (not persisted in KV).

2. **Authority**: Pages API routes assign `actionSeq` via the reducer and broadcast through `createGameNotifier` (`WebSocketNotifications.gameAction` / `gameSnapshot`). KV stores `worldConflictState` including `actionSeq`; ephemeral replay fields are stripped on save.

3. **Broadcast cadence**:
   - Human end-turn: one `gameAction` per queued move, then `endTurn`, then optional checkpoint `gameSnapshot` after AI chain or turn batch
   - AI: one `gameAction` per AI step; `gameSnapshot` when the AI batch completes
   - Game start / reconnect: `gameSnapshot` at current `actionSeq`

4. **Client**: `WorldConflictSyncClient` replays actions with the same reducer; observers animate via `MoveReplayer.replayAction` using action presentation. Acting player keeps local `MoveQueue` until POST `/end-turn`; undo remains client-only.

5. **No `gameUpdate` for ACTIVE play** — clients ignore legacy `gameUpdate` when `status === 'ACTIVE'`. Waiting-room lifecycle events keep custom payloads.

## Consequences

- Observers see human moves sequentially during end-turn (improvement over single batched snapshot)
- Smaller KV records (no persisted `turnMoves` / `lastAttackSequence`)
- Shared vocabulary with tank-battle and future galactic-conflict / galactopoly migrations
- Deploy: shared WebSocket worker + world-conflict Pages (no new DO)

## References

- [ADR 0005 — Action-sync protocol](0005-action-sync-protocol.md)
- [packages/world-conflict/CONTEXT.md](../packages/world-conflict/CONTEXT.md)
