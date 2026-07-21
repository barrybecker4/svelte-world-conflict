# Sudoku Race — domain glossary

Multiplayer sudoku built on the shared multiplayer framework (SvelteKit + KV + game-state DO + WebSocket notify).

## Product

- **Sudoku Race** — competitive or collaborative sudoku for 1–6 human players.
- **Package:** `sudoku-race` (npm workspace), dev port **5183**, WebSocket/KV identifier `sudoku-race`.

## Play modes

| Mode              | Behavior                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Competitive**   | Each player has a private copy of the same puzzle. First correct completion wins. Others see filled % only during play.                 |
| **Collaborative** | One shared board; any player may edit empty non-given cells (last write wins). Game ends when the shared board is complete and correct. End-game results show each player's contribution % (cells credited by last write). |

## Puzzle generation

- Norvig-style constraint propagation (`assign` / `eliminate` / `search`).
- **Grid sizes:** 9×9 or 16×16.
- **Difficulty:** clue-count tiers (easy / medium / hard) with unique-solution verification when removing givens.

## Settings (create-time)

- `playMode`, `difficulty`, `gridSize`, `allowValidation`, `showValidationReasons`, `allowPencilMarks`, `maxPlayers` (1–6).

## Validation

When `allowValidation` is on, each guess is auto-validated against the solution: correct (green) and wrong (red) non-given cells. Results are private in competitive mode and shared in collaborative mode.

When `showValidationReasons` is also on, wrong cells with a visible rule conflict (same digit already in the row, column, or box) show a tooltip explaining the conflict; selecting that cell highlights the conflicting peers. Wrong cells with no visible conflict stay red without a reason.

## Candidates

When `allowPencilMarks` is on, the UI exposes a **Candidates** toggle that shows computed possible digits for each empty cell (client-only; not synced to server or other players).

## Lifecycle

`PENDING` (lobby) → `ACTIVE` (playing) → `COMPLETED` (results). Host may start early or lobby auto-starts when all seats are filled.
