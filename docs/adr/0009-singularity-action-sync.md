# ADR 0009 — Into the Singularity: Action-Sync Protocol

**Status:** Accepted  
**Date:** 2026-06-27  
**Relates to:** [ADR 0005](0005-action-sync-protocol.md) (action-sync protocol), [ADR 0007](0007-galactic-conflict-action-sync.md) (Galactic Conflict action-sync)

## Context

Into the Singularity used a legacy `gameUpdate` push pattern: every tick and every player action serialised the full `GameState`, trimmed history tails, and broadcast the result via `WebSocketNotifications.gameUpdate`. Clients applied incoming state through merge helpers (`mergeEventLogsForUpdate`, `mergePendingPolicyVotes`) to compensate for trimmed broadcasts.

Problems:
- WS payloads of 200–500 KB per tick (trimmed to 30 events / N macro history entries)
- Client merge hacks caused ordering bugs and stale policy-vote UI
- No monotonic `actionSeq`; clients used `lastUpdateAt` + tick cursor comparisons
- Simulation state was server-only (GameLoop class + in-memory `accumulatedDays`)

## Decision

Adopt ADR 0005 action-sync protocol for Into the Singularity, mirroring the Galactic Conflict implementation (ADR 0007) with one key constraint:

**Phases 1–4:** Wrap existing `GameLoop`/`advanceSimulationTick` rather than rewriting to a pure simulation kernel. The `advanceSimulation` action carries **presentation deltas** (new event log entries, macro history entries, tick/date cursors) in its wire payload. Clients apply these deltas; full state arrives via `gameSnapshot` on join/reconnect/end and tick HTTP responses.

**Phase 5 (pure kernel — done for server path):** Simulation tick orchestration lives in pure `lib/game/simulation/advanceSimulation` (and day/weekly/macro modules under the same tree). GameRoom is the sole ACTIVE writer (ADR 0010); `GameLoop` / Pages `GameLoopService` are removed. The client `SingularitySyncClient` still applies **presentation deltas only** for `advanceSimulation` until remaining `Math.random` call sites on the day pipeline are wired through `simulationRng` — do not pretend client full-reduce until that determinism seam is closed (follow-on: Phase 5b client replay).

### Architecture

```
Server tick / player action
  → reduceSingularity(state, players, action, serverContext)
      serverContext.executeAdvanceSimulation  →  advanceSimulationTick (GameLoop wrapper)
      serverContext.executePlayerAction       →  executeAction (existing handlers)
  → stateForPersistence + actionSeq++
  → saveGame
  → broadcastGameAction(gameId, seq, wireAction)   // new
  → gameUpdate(game)                               // legacy, removed in Phase 4

Client WS
  → gameAction(seq, wireAction)
      SingularitySyncClient.applyAction
        advanceSimulation: apply presentation deltas only
        player actions:    seq-track only (full state from tick HTTP)
  → gameSnapshot(seq, state)
      SingularitySyncClient.applySnapshot
```

### `actionSeq` persistence

Added to `GameState.actionSeq` and `GameStateData.actionSeq`. Incremented by `reduceSingularity` for every applied action. Persisted in KV/DO alongside game state. Clients read it from `gameSnapshot`; the `gameAction` envelope carries `seq` directly.

### `simulationAccumulatedDays` persistence

`accumulatedDays` (fractional day accumulator) was ephemeral in `ActiveLoopEntry`. Moving it to `GameState.simulationAccumulatedDays` allows the reducer to be stateless with respect to the loop cache and enables server→client cursor visibility.

### Wire presentation for `advanceSimulation`

Not persisted. Carries:
- `newEventLogEntries` — entries appended in this tick (replaces tail-30 trim)
- `newMacroHistoryEntries` — weekly/daily snapshots added this tick
- `policyPrompts` — newly surfaced policy questions
- `tickCount`, `currentDate` — simulation cursor update
- `daysProcessed`, `policyResolved`, `gameCompleted` — routing metadata

### Rollout

Dual broadcast during transition (env flag `SINGULARITY_ACTION_SYNC_ONLY`). Legacy `gameUpdate` removed in Phase 4 once clients handle `gameAction`/`gameSnapshot`.

## Consequences

- Removes `mergeEventLogsForUpdate` and `mergePendingPolicyVotes` (Phase 4 cleanup)
- Removes history-tail trim constants for WS path
- Enables correct ordering for multi-instance Pages deployments
- Phase 5 pure kernel is the single server mutation path for calendar ticks; Phase 5b (seeded RNG + client full-reduce) remains for deterministic client replay of `advanceSimulation`
