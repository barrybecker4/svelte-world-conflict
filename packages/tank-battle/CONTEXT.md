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

## Rules (v1)

- Internal walls: bullets stop and chip HP; destroyed segments become gaps.
- Outer boundary: bullets ricochet; tanks bounce.
- Friendly fire: all shots damage any tank, including the shooter.
- Match starts after a 3-2-1 countdown.

## Related

- [Multiplayer platform](../multiplayer-framework/CONTEXT.md)
- [Galactic Conflict](../galactic-conflict/CONTEXT.md) — player slot / lobby patterns
