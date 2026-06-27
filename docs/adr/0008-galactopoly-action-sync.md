# Galactopoly action-sync

## Status

Accepted

## Context

Galactopoly synced via full `gameUpdate` snapshots with optional `playerEvents` and `aiActions` side channels. Movement replays were persisted in KV (`recentMovementReplays`). Some routes (building, mortgage, sell-property) saved without WebSocket broadcast.

[ADR 0005](0005-action-sync-protocol.md) defines the shared protocol. [World Conflict (ADR 0006)](0006-world-conflict-action-sync.md) is the closest analog: turn-based, Pages-authoritative, one action per logical step.

## Decision

1. **Actions** (`packages/galactopoly/src/lib/game/actions/`): serializable union covering all gameplay POST routes (`roll`, `endTurn`, `buyProperty`, trade, auction, etc.). `reduceGalactopoly` delegates to existing mechanics managers. Presentation attaches `movementReplays`, `playerEvents`, and optional `landingAction` on wire only.

2. **Authority**: Pages API routes assign `actionSeq` via reducer and broadcast through `createGameNotifier` (`gameAction` / `gameSnapshot`). KV/DO stores stripped state; `recentMovementReplays` is not persisted.

3. **Broadcast cadence**:
   - Human action: one `gameAction` per POST
   - AI turn batch: `gameSnapshot` with optional presentation (AI decisions are server-only; observers sync via snapshot + presentation)
   - Game start / reconnect: `gameSnapshot` at current `actionSeq`

4. **Client**: `GalactopolySyncClient` replays human actions; ignores ACTIVE `gameUpdate`; processes presentation for token animations and event log.

5. **No `gameUpdate` for ACTIVE play** — waiting-room lifecycle events unchanged.

## Consequences

- Smaller persisted state (no replay arrays in DO)
- Consistent multi-client sync for building/mortgage/sell routes
- Shared vocabulary with other migrated games
- Deploy: shared WebSocket worker + galactopoly Pages (no new DO)

## References

- [ADR 0005 — Action-sync protocol](0005-action-sync-protocol.md)
- [ADR 0006 — World Conflict action-sync](0006-world-conflict-action-sync.md)
- [packages/galactopoly/CONTEXT.md](../packages/galactopoly/CONTEXT.md)
