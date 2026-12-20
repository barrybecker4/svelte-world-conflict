# Sudoku Race — domain glossary

Multiplayer sudoku built on the shared multiplayer framework (SvelteKit + KV + game-state DO + WebSocket notify). Lobby join mode is **single** (**Join game**). Friends join with the 4-character **Room code**.

## Product

- **Sudoku Race** — competitive or collaborative sudoku for 1–6 human players.
- **Package:** `sudoku-race` (npm workspace), dev port **5183**, WebSocket/KV identifier `sudoku-race`.

## Play modes

| Mode              | Behavior                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Competitive**   | Each player has a private copy of the same puzzle. First correct completion wins. Others see filled % only during play.                 |
| **Collaborative** | One shared board; empty and wrong non-given cells are last-write-wins. A player's correct digit is locked — teammates cannot clear or overwrite it. Game ends when the shared board is complete and correct. During play the sidebar shows live contribution %; cells show player-colored authorship accents. End-game results show each player's contribution % (cells credited by last write). |

## Puzzle generation

- Norvig-style constraint propagation (`assign` / `eliminate` / `search`).
- **Grid sizes:** 4×4, 9×9, or 16×16.
- **Difficulty:** clue-count tiers (easy / medium / hard) with unique-solution verification when removing givens.

## Settings (create-time)

- `playMode`, `difficulty`, `gridSize`, `allowValidation`, `showValidationReasons`, `allowPencilMarks`, `allowCellNotes`, `mistakeLimit` (5 / 10 / 20 / 0=unlimited; default 5), `maxPlayers` (1–6).

## Validation

When `allowValidation` is on, each guess is auto-validated against the solution: correct (dark green) and wrong (dark red) non-given cells. Results are private in competitive mode. In collaborative mode, wrong guesses are private to the placer (teammates see those cells as empty until corrected); correct digits are shared. `showValidationReasons` is always on with validation: wrong cells with a visible rule conflict (same digit already in the row, column, or box) show a tooltip explaining the conflict; selecting that cell highlights the conflicting peers. Wrong cells with no visible conflict stay red without a reason.

## Incorrect guesses

When `mistakeLimit` is greater than 0, each seat has a per-player counter of incorrect placements (non-zero digit that changes the cell and does not match the solution). Hitting the limit eliminates that seat. The game ends (RESULTS, solution revealed) when someone solves or every occupied seat is eliminated. Unlimited (`0`) preserves no-elimination play.

## Attribution (collaborative)

- Each filled non-given cell is credited to the last writer (`enteredBySlot`), except a correct digit credited to another player cannot be cleared or overwritten (credit cannot be stolen).
- Board cells show a player-colored inset square (stronger/thicker for your own cells). With validation off, the digit itself is tinted in the player color; with validation on, digit color stays reserved for correct/wrong.
- Hover/focus shows “Entered by {name}”. Selecting an attributed cell highlights that player in the sidebar.
- Player colors are pastel; validation green/red are dark and saturated so the channels do not collide.

## Candidates

When `allowPencilMarks` is on, the UI exposes a **Candidates** toggle that shows computed possible digits for each empty cell (client-only; not synced to server or other players).

## Cell notes

When `allowCellNotes` is on, each player may leave short private free-text notes on empty cells (e.g. “2, 4, or 6”). Notes are stored only in the browser (`localStorage` per game + seat), never synced. Placing a digit (or a teammate filling the cell) clears that cell’s note. Distinct from Candidates.

## Lifecycle

`PENDING` (lobby) → `ACTIVE` (playing) → `COMPLETED` (results). Host may start early or lobby auto-starts when all seats are filled.

**Rematch**:
A new game created from a completed game that copies seats, host, `maxPlayers`, and settings. Idempotent via `rematchGameId` on the source game. Solo rematches auto-start. Multiplayer rematches open a short lobby; each seated human **arrives** when they open the rematch page, and the game auto-starts once every named human seat has arrived (`rematchArrivedSlots`). Other players see **Join rematch** once `rematchGameId` is set; clients stay subscribed through COMPLETED so that link arrives. Uses shared `createRematchRouteKit` (see multiplayer-framework **Rematch**).
