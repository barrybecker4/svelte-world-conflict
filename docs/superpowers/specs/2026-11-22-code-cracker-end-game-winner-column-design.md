# Code Cracker End-game winner column primary

Date: 2026-11-22  
Package: `packages/code-cracker`  
Status: approved for planning

## Goal

When a match ends with a winner and many Guesser columns are visible, the winning seat must read as primary: expanded under Master squish focus, and clearly marked as Winner in both the Master column board and the Guesser seat list. Column order stays unchanged.

## Constraints

| Topic | Choice |
| ----- | ------ |
| Column order | Unchanged (no winner-first reorder) |
| Focus vs winner | Distinct: accent focus outline may move; winner styling stays on the winner |
| No-winner / resign | No auto-focus to a “winner”; no Winner chrome |
| Scope | `packages/code-cracker` only |

## Decisions

| Topic | Choice |
| ----- | ------ |
| Auto-focus | On transition into `COMPLETED` with `winnerSlotIndex != null`, set `focusedSlot` once; do not re-force on later refreshes |
| Visual language | Reuse existing success / solved green (`#22c55e` / `--color-success`), not a new gold palette |
| Surfaces | Master column + GuesserNav seat row |
| Manual focus | Still allowed after auto-focus; winner class remains |
| Copy | Short label `Winner` |

## Behavior

1. When status **transitions** into `COMPLETED` with `winnerSlotIndex != null`, assign `focusedSlot = winnerSlotIndex` once in `applyGame`. Do **not** re-force focus on later completed refreshes (so manual focus after the end still sticks).
2. Master squish layout already expands the focused column; that one-shot auto-focus makes the winner primary when columns do not fit equally.
3. Mark the winning board column and nav row with a `winner` class derived from `winnerSlotIndex` when completed and not `noWinner` (recomputed from game state every render — independent of focus).
4. If the Master later focuses another seat, focus styling moves; winner styling does not.
5. If `noWinner` or `winnerSlotIndex === null`, skip auto-focus-for-winner and winner classes (leave existing focus rules alone).

During `ACTIVE` play, existing focus rules (pending score, first board, manual click) are unchanged.

## Components

### `src/routes/game/[gameId]/+page.svelte`

- In `applyGame`, detect transition into completed (previous status was not `COMPLETED`, new status is). If `winnerSlotIndex != null`, set `focusedSlot` to that index once.
- Children derive winner chrome from `game`; no extra prop required unless convenient.

### `MasterColumns.svelte`

- Derive `winnerSlot = game.status === 'COMPLETED' && !game.codeCracker.noWinner ? game.codeCracker.winnerSlotIndex : null` (or equivalent props from the page).
- On the matching column: `class:winner`, success border + light green wash; column head shows a small `Winner` chip.
- Keep existing `.focused` accent outline independent so focused+winner can show both.
- Expose test hook: `data-winner="true"` on the winner column (keep existing `data-testid="master-col-{slot}"`).

### `GuesserNav.svelte`

- Derive the same winner seat from `game` when completed.
- Winner row: extend the existing green solved cue; add compact `Winner` meta text.
- Expose `data-winner="true"` on the winner nav button (keep `data-testid="nav-guesser-{slot}"`).

## Copy / a11y

- Visible label: `Winner`
- Prefer `data-winner="true"` on existing interactive nodes rather than new testids that replace them

## Out of scope

- Reordering columns
- Guesser private board layout changes (single stack)
- Result dialog / rematch flow changes
- Shared-ui or multiplayer-framework changes

## Test plan

- Completed with winner + enough boards to squish: focused slot is winner; winner column expanded; `data-winner="true"` on that column and nav row.
- After clicking another nav/column seat: focus moves; winner markers remain on the winner.
- Resign / no winner: no winner markers; focus not forced for winner.
- Guesser client (no Master columns): nav still marks the winner.
- Active play: pending-score focus behavior unchanged.
