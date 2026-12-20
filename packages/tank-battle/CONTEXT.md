# Tank Battle — CONTEXT

Real-time multiplayer tank arena inspired by classic arcade combat. Up to six players (human or AI) fight in neon-lit arenas until one tank remains. Lobby join mode is **single** (**Join game**). Friends join with the 4-character **Room code**.

## Core terms

| Term               | Meaning                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Game**           | A lobby or active match identified by `gameId` (`tb-` prefix).                                                                                   |
| **Arena**          | The map: destructible internal walls plus an indestructible outer boundary.                                                                      |
| **Tank**           | A player's vehicle with HP, classic rotate/thrust controls, and one active bullet.                                                               |
| **Elimination**    | Dead tanks are out; last alive wins. Eliminated humans spectate.                                                                                 |
| **Slot**           | Pre-game player position (`Set`, `AI`, `Open`, `Disabled`) — same model as Galactic Conflict.                                                    |
| **playMode** | `local` = browser sim (≤1 human); `room` = Tick Room DO. Uses framework `resolveTickRoomPlayMode` / **Local Tick Session**. |
| **TankBattleRoom** | Durable Object (room worker) for `playMode: room` — 20 Hz authoritative ticks, WebSocket input, `gameUpdate`. |
| **Rematch** | Sibling game from a COMPLETED match copying seats and settings. Initiator stays seated; other humans become Open so the lobby lists the game. Idempotent via `rematchGameId`. Solo auto-starts; multi-human waits for join / arrivals (`rematchArrivedSlots`) or host start. |

## Rules (v1)

- Internal walls: bullets stop and chip HP; destroyed segments become gaps.
- Outer boundary: bullets ricochet; tanks bounce.
- Friendly fire: all shots damage any tank, including the shooter.
- Match starts after a 3-2-1 countdown.

## Realtime architecture

- **PENDING** lobby games: Shared game-state store + KV backup (ADR 0015); waiting-room reads merge DO / KV / room.
- **ACTIVE `local`**: browser runs `reduceTankBattle` at 20 Hz; no TankBattleRoom. Finish via `POST /api/game/:id/complete` → KV COMPLETED + stats.
- **ACTIVE `room`**: `TankBattleRoom` DO on the room worker (port 8789) runs 20 Hz authoritative ticks, accepts WebSocket input, and broadcasts updates to connected clients.
- **COMPLETED** matches: KV only; room worker stopped; Shared store cleared.
- **Lobby notifications**: shared multiplayer WebSocket worker (8787) for waiting-room events (`gameStarted`, `playerJoined`, etc.).
- **In-match transport (room)**: room worker WebSocket (8789). One `GET /api/game/:gameId` on mount ensures the room is started (skipped for `playMode: local`).

Local: `npm run dev` from `packages/tank-battle` (Vite + Pages/KV + room 8789). Solo / solo+AI do not need the room worker. With lobby notify: `npm run dev:full -w tank-battle`.

### Verify solo skips the room DO

1. Create a 1-human + AI match; create/GET response should include `playMode: 'local'`.
2. Room worker should stay quiet (no `/start`, no tick alarms) for the whole match.
3. On finish, client `POST …/complete`; game is COMPLETED in KV.
4. Control: a 2-human match still starts the room and ticks at 20 Hz.

## Related

- [Multiplayer platform](../multiplayer-framework/CONTEXT.md)
- [Galactic Conflict](../galactic-conflict/CONTEXT.md) — player slot / lobby patterns
- [Tick Room Host ADR](../../docs/adr/0013-tick-room-host.md)
