# ADR 0010 — Into the Singularity: GameRoom sole ACTIVE writer

**Status:** Accepted  
**Date:** 2026-06-30  
**Relates to:** [ADR 0009](0009-singularity-action-sync.md) (action-sync protocol), [ADR 0005](0005-action-sync-protocol.md) (action-sync protocol)

## Context

After ADR 0009, simulation ticks run in the **GameRoom** Durable Object (1 Hz `advanceSimulation`), while player actions, proposals, and player events still mutated state from **SvelteKit Pages** via HTTP POST. Both paths wrote to the shared game-state store, requiring:

- Optimistic concurrency retries (`VersionConflictError`)
- `notifyGameRoom()` reloads after every Pages save
- Per-tick `ensureFreshFromStorage()` in GameRoom
- A legacy Pages tick path (`GameLoopService` / `process-all`) as a second simulation writer

This two-writer model added coordination complexity and latent race bugs.

## Decision

For **ACTIVE** games, **GameRoom DO is the sole mutator** of authoritative game state:

1. **Ticks** — unchanged; GameRoom interval loop runs `advanceSimulation`.
2. **Player mutations** — `POST /action`, `POST /proposal`, `POST /player-event` are proxied from Pages to GameRoom via `GAME_ROOM_SERVICE` (service binding) or local HTTP in dev.
3. **Persistence and broadcast** — GameRoom saves via `GameStorage` and notifies the shared WebSocket worker (`roomNotifier.ts`).
4. **Pages retains** — PENDING lobby CRUD, one-time ACTIVE handoff on start/join-auto-start, reads (`GET /state`, macro-history, recap), ACTIVE leave (game delete + stop room).

GameRoom processes `fetch` handlers and tick callbacks **serially** on one DO instance, eliminating in-memory races between ticks and player actions.

### Architecture

```
Client POST /api/game/[id]/action|proposal|player-event
  → Pages (status check)
  → GameRoomClient.forward* (service binding)
  → GameRoom DO
      loadGameState (cold start only)
      applyPlayerAction | applyProposal | applyPlayerEvent
      persistAndBroadcast (actionSeq++, save, WS notify)
  → JSON response passthrough to client
```

### Removed

- Pages-side ACTIVE `storage.saveGame` for action/proposal/player-event
- `notifyGameRoom()` coordination
- GameRoom `/notify` endpoint
- Pages tick path: `GameLoopService.processGameTick`, `process-all` API, in-memory loop registry

## Consequences

- Single writer for ACTIVE play; version conflicts are rare (cold-start / reload safety net only)
- Pages deployment can scale horizontally without competing for ACTIVE writes
- GameRoom worker must be running for ACTIVE mutations (503 if unreachable; no Pages fallback save)
- Local dev requires GameRoom worker (`npm run dev -w into-the-singularity` or `npm run dev:worker` on port **8791**)
- Tank Battle pattern: room DO owns realtime authority; Pages is lobby + proxy

## References

- [packages/into-the-singularity/docs/00-ARCHITECTURE.md](../packages/into-the-singularity/docs/00-ARCHITECTURE.md)
- [ADR 0009](0009-singularity-action-sync.md)
