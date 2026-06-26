# Action-sync protocol

## Status

Accepted

## Context

Multiplayer games in this monorepo historically broadcast full **Game state** snapshots over WebSockets after each change. That is simple but bandwidth-heavy for large or high-frequency state (maps, 20 Hz positions). Tank Battle added a second WebSocket for position snapshots to work around head-of-line blocking and enable interpolation.

We want a reusable pattern: authoritative server applies deterministic **Actions**, clients replay the same reducer, and sync uses small incremental messages plus occasional snapshots.

## Decision

1. **Framework** (`multiplayer-framework/shared/sync/`): wire types `gameSnapshot`, `gameAction`, optional `catchUp`; pure helpers `detectSeqGap`, `shouldApplySnapshot`; `createGameNotifier` for `/notify` payloads.

2. **Server authority**: Only the server (or game room DO) validates and applies actions. Clients never invent randomness or outcomes.

3. **Deterministic reducers** live in each game package (`reduceTankBattle`, future `reduceWorldConflict`, etc.). RNG draws are either embedded in the action or advanced from seeded state stored in game state.

4. **Sync model**:
   - `gameSnapshot` on join, reconnect, and game end (checkpoint at `seq`)
   - `gameAction` for each incremental step (monotonic `seq`)
   - Gap → full snapshot resync (v1); action tail catch-up is a future optimization

5. **Tank Battle pilot**: `tickFrame` actions replace position WebSocket + gated `gameUpdate`. Render-only interpolation between consecutive authoritative states preserves 60fps motion.

6. **Fail fast**: ACTIVE tank-battle play requires `TankBattleRoom` DO. No KV-side simulation fallback.

## Consequences

- Smaller WebSocket payloads for high-frequency games
- Shared vocabulary for world-conflict, galactic-conflict, galactopoly, singularity migrations
- Games with LLM-driven state (Depths & Dragons, Mastery Quest) remain snapshot-based; actions are not a universal fit
- Breaking wire change for tank-battle clients (position channel removed)
