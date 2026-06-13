# Tank Battle — CONTEXT

Real-time multiplayer tank arena inspired by classic arcade combat. Up to six players (human or AI) fight in neon-lit arenas until one tank remains.

## Core terms

| Term | Meaning |
| --- | --- |
| **Game** | A lobby or active match identified by `gameId` (`tb-` prefix). |
| **Arena** | The map: destructible internal walls plus an indestructible outer boundary. |
| **Tank** | A player's vehicle with HP, classic rotate/thrust controls, and one active bullet. |
| **Elimination** | Dead tanks are out; last alive wins. Eliminated humans spectate. |
| **Slot** | Pre-game player position (`Set`, `AI`, `Open`, `Disabled`) — same model as Galactic Conflict. |
| **TankBattleRoom** | Durable Object (room worker) that owns ACTIVE match state, runs 20 Hz authoritative ticks, accepts WebSocket input, and broadcasts `gameUpdate`. |

## Rules (v1)

- Internal walls: bullets stop and chip HP; destroyed segments become gaps.
- Outer boundary: bullets ricochet; tanks bounce.
- Friendly fire: all shots damage any tank, including the shooter.
- Match starts after a 3-2-1 countdown.

## Realtime architecture

- **PENDING** lobby games: Cloudflare KV only (no shared game-state DO probe on read).
- **ACTIVE** matches: `TankBattleRoom` DO when the room worker is running; otherwise Pages runs ticks/input against KV (client polls `/api/admin/process-ticks` as fallback).
- **COMPLETED** matches: KV only; room worker stopped.
- **Lobby notifications**: shared multiplayer WebSocket worker (`/notify`).
- **In-match transport**: shared WebSocket worker (8787) for `gameUpdate`; input via Pages API → room worker HTTP. Browser never connects to port 8789 directly.

Local dev: shared WS on port 8787 + app with KV and room worker via `npm run dev:wrangler` (mirrors Into the Singularity). Or `npm run dev:full -w tank-battle` for both in one command.

## Related

- [Multiplayer platform](../multiplayer-framework/CONTEXT.md)
- [Galactic Conflict](../galactic-conflict/CONTEXT.md) — player slot / lobby patterns
