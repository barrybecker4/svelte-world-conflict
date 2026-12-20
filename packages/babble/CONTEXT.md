# Babble

## Purpose

Babble is a multiplayer Scrabble-inspired word game: players place connected letter tiles on a shared 15×15 board to score points. Visual language is ink & neon (not a traditional Scrabble board clone).

## Ubiquitous language

| Term | Meaning |
| --- | --- |
| **Board** | Shared 15×15 grid with premium squares; tiles once committed are public |
| **Rack** | Private shelf of up to 7 tiles for one player |
| **Bag** | Shared remaining tiles; refill after play/exchange |
| **Blank** | Wildcard tile; when played it shows the chosen letter |
| **Draft** | Private tentative placement before Submit (not visible to others) |
| **Play mode** | `turn` (classic one-at-a-time) or `async` (everyone may submit anytime; first valid submit wins conflicts) |
| **Hints** | Optional lobby setting; shows top 5 legal placements from rack + board |
| **Pass / Exchange** | Skip scoring (pass) or swap rack tiles with the bag (exchange) |
| **Timeout** | In turn mode with a timer, an expired turn counts as a pass |
| **Going out** | Bag empty and a player clears their rack; remaining opponents' rack face values transfer to that player |
| **No legal plays** | Bag empty and no named seat has a legal placement; game ends with the same rack-face-value penalty as a pass round |
| **Endgame rack penalty** | When the game ends by a full round of passes/timeouts (or no legal plays), each player subtracts the face value of tiles left on their rack (scores may go negative) |

## Relationships

- Uses shared `word-dictionary` (OpenList lengths 2–15).
- Multiplayer sync via `multiplayer-framework` WebSockets + `BABBLE_KV`.
- Lobby join mode is **single** (**Join game**). Friends join with the 4-character **Room code**.
