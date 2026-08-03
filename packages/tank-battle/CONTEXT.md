# Tank Battle — CONTEXT

Real-time multiplayer tank arena inspired by classic arcade combat. Up to six players (human or AI) fight in neon-lit arenas until one tank remains.

## Core terms

| Term               | Meaning                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Game**           | A lobby or active match identified by `gameId` (`tb-` prefix).                                                                                   |
| **Arena**          | The map: destructible internal walls plus an indestructible outer boundary.                                                                      |
| **Tank**           | A player's vehicle with HP, classic rotate/thrust controls, and one active bullet.                                                               |
| **Elimination**    | Dead tanks are out; last alive wins. Eliminated humans spectate.                                                                                 |
| **Slot**           | Pre-game player position (`Set`, `AI`, `Open`, `Disabled`) — same model as Galactic Conflict.                                                    |
| **TankBattleRoom** | Durable Object (room worker) that owns ACTIVE match state, runs 20 Hz authoritative ticks, accepts WebSocket input, and broadcasts `gameUpdate`. |

## Rules (v1)

- Internal walls: bullets stop and chip HP; destroyed segments become gaps.
- Outer boundary: bullets ricochet; tanks bounce.
- Friendly fire: all shots damage any tank, including the shooter.
- Match starts after a 3-2-1 countdown.

## Realtime architecture

- **PENDING** lobby games: Shared game-state store + KV backup (ADR 0015); waiting-room reads merge DO / KV / room.
- **ACTIVE** matches: `TankBattleRoom` DO on the room worker (port 8789) runs 20 Hz authoritative ticks, accepts WebSocket input, and broadcasts `gameUpdate` to connected clients.
- **COMPLETED** matches: KV only; room worker stopped; Shared store cleared.
- **Lobby notifications**: shared multiplayer WebSocket worker (8787) for waiting-room events (`gameStarted`, `playerJoined`, etc.).
- **In-match transport**: room worker WebSocket (8789) for `gameUpdate` and input during ACTIVE play. One `GET /api/game/:gameId` on mount ensures the room is started. No KV tick polling — if the room worker is unreachable, the client shows an error.

Local dev: run `npm run dev` from `packages/tank-battle` (starts Vite, Pages/KV, and room worker on 8789). For lobby notifications too, use `npm run dev:full -w tank-battle`.

## Related

- [Multiplayer platform](../multiplayer-framework/CONTEXT.md)
- [Galactic Conflict](../galactic-conflict/CONTEXT.md) — player slot / lobby patterns
