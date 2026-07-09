---
status: accepted
---

# Player-event HTTP routes

The WebSocket Durable Object notifies game apps when a player disconnects or goes idle. Games that use **named-seat lobby rosters** while `PENDING` need an HTTP endpoint the DO can call to clear or update seats server-side.

## When required

Implement `POST /api/game/[gameId]/player-event` when:

1. The game uses **slot-based waiting rooms** (`PENDING` roster with empty named seats).
2. Disconnect while `PENDING` should **free the seat** (or apply game-specific elimination rules while `ACTIVE`).
3. The game registers a player-event callback URL with the WebSocket worker.

Games with this route today:

| Game | Primary behavior |
|------|------------------|
| world-conflict | Eliminate disconnecting player during `ACTIVE`; ignore when not active |
| galactopoly | Lobby roster + in-game lifecycle (Monopoly-style) |
| boggle | Clear pending seat on disconnect via `clearPendingPlayerSeat` |
| sudoku-race | Clear pending seat on disconnect |
| fermi-showdown | Clear pending seat on disconnect |
| depths-and-dragons | Slot events via `handlePlayerSlotEventRoute` (richer body parsing) |
| into-the-singularity | Singularity-specific roster / session handling |

## When optional

Skip `player-event` when:

- The game has **no waiting-room roster** (instant join, single-player, or session-worker architecture like Mastery Quest).
- Disconnect during `PENDING` is a no-op and empty seats are not reused (rare).
- Tank-battle, space-war, tic-tac-toe, matchwise, capablanca-shogi, quantum-tic-tac-toe, galactic-conflict: no route file; rely on HTTP polling / WS snapshot only.

## Contract

Request body (minimum):

```json
{ "type": "disconnect" | "reconnect" | "idle", "playerId": "<slotIndex or id>", "timestamp": 0 }
```

Framework shared type: `PlayerEventPayload` in `multiplayer-framework/shared`.

Handler guidelines:

- Return `200` with `{ ok: true }` when the event is ignored (unknown game, wrong phase) — the DO should not retry forever.
- Use `requirePlatform(platform)`; never `platform!`.
- After mutating game state, notify WebSocket clients (`notifyLobbyRosterChange` or game snapshot).

## Reference implementations

- Named-seat clear: [packages/boggle/src/routes/api/game/[gameId]/player-event/+server.ts](../../packages/boggle/src/routes/api/game/[gameId]/player-event/+server.ts)
- Active-game elimination: [packages/world-conflict/src/routes/api/game/[gameId]/player-event/+server.ts](../../packages/world-conflict/src/routes/api/game/[gameId]/player-event/+server.ts)
- Extracted handler: [packages/depths-and-dragons/src/lib/server/players/playerSlotEventRoute.ts](../../packages/depths-and-dragons/src/lib/server/players/playerSlotEventRoute.ts)
