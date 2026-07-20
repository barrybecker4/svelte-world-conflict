# Galactic Conflict action-sync

## Status

Accepted

## Context

Galactic Conflict historically synced via full `gameUpdate` snapshots after player actions (send armada, build ships, resign) and after server-side event processing (armada arrivals, battles, resource ticks, AI). Real-time play also relied on client keep-alive polling to drive `EventProcessor`.

[Tank Battle action-sync (ADR 0005)](0005-action-sync-protocol.md) and [World Conflict action-sync (ADR 0006)](0006-world-conflict-action-sync.md) established the shared pattern: deterministic reducers, monotonic `actionSeq`, `gameAction` / `gameSnapshot` wire messages, and `createGameNotifier`.

Galactic Conflict is real-time and **Pages-authoritative** (no per-game room Durable Object). Most state changes are server-timed simulation steps, not human POSTs.

## Decision

1. **Actions** (`packages/galactic-conflict/src/lib/game/actions/`): serializable union `sendArmada`, `buildShips`, `resign`, `advanceSimulation`. `reduceGalacticConflict` delegates to shared command helpers and `processGameState` for simulation. Wire presentation on `advanceSimulation` carries battle replays and transient UI events (not persisted in KV).

2. **Authority**: Pages API routes and `EventProcessor` assign `actionSeq` via the reducer and broadcast through `createGameNotifier` (`WebSocketNotifications.gameAction` / `gameSnapshot`). KV stores stripped state via `stateForPersistence` (no ephemeral replay arrays).

3. **Broadcast cadence**:
   - Player POST: one `gameAction` per action; optional follow-up `advanceSimulation` when inline event processing runs (e.g. after send armada)
   - Event processor / keep-alive: one `gameAction` per simulation cycle when state changes
   - Game start / reconnect / game end: `gameSnapshot` at current `actionSeq`

4. **Client**: `GalacticConflictSyncClient` replays actions with the same reducer. Battle animations queue from `advanceSimulation` presentation. Gap → GET `/api/game/[gameId]` resync.

5. **No `gameUpdate` for ACTIVE play** — clients ignore legacy `gameUpdate` when `status === 'ACTIVE'`. Waiting-room lifecycle events keep custom payloads.

6. **v1 simulation granularity**: one `advanceSimulation` action per `processGameEvents` cycle (bundles armada arrivals, ticks, AI). Finer per-step actions are a future optimization. See [ADR 0014](0014-galactic-conflict-simulation-follow-ups.md).

## Consequences

- Smaller WebSocket payloads during active play
- Shared vocabulary with world-conflict and tank-battle
- Client keep-alive still drives simulation when tabs are open; closed tabs depend on other clients or future scheduled processing
- Deploy: shared WebSocket worker + galactic-conflict Pages (no new DO)

## References

- [ADR 0005 — Action-sync protocol](0005-action-sync-protocol.md)
- [ADR 0006 — World Conflict action-sync](0006-world-conflict-action-sync.md)
- [ADR 0014 — Galactic Conflict simulation follow-ups](0014-galactic-conflict-simulation-follow-ups.md)
- [packages/galactic-conflict/CONTEXT.md](../packages/galactic-conflict/CONTEXT.md)
