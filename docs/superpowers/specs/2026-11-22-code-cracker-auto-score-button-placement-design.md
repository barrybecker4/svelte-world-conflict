# Code Cracker Auto-score button placement

Date: 2026-11-22  
Package: `packages/code-cracker`  
Status: approved for planning

## Goal

Stop the Master’s Auto-score control from forcing horizontal overflow (and misaligned score badges) in equal-width columns. Keep the action next to the pending row that needs scoring.

## Constraints

| Topic | Choice |
| ----- | ------ |
| Equal-width columns | No horizontal scroll; button must not widen the row past the column |
| Squish / non-focused columns | Horizontal scroll may still appear (unchanged) |
| Badge alignment | Pending row trailing slot matches scored-row badge column |
| Placement | Compact inline on the pending guess row (not header / top / bottom stack) |

## Decisions

| Topic | Choice |
| ----- | ------ |
| Label | `Score` (short; no countdown in the label) |
| Countdown | Remains in the column header only (existing timer) |
| Tooltip | Native `title` on the shared-ui `Button`, e.g. `Score this guess now (auto-scores in 6s)` — countdown in tooltip when a deadline exists |
| Placement | Trailing slot of the pending row (where `ScoreBadges` sit on scored rows) |
| Test id | Keep `data-testid="auto-score"` |

## Layout

Current problem: `GuessStack` puts a full `Auto-score (Ns)` primary button on the pending row. That text is wider than the badge pair, so `width: max-content` rows overflow and equal-width Master columns scroll horizontally.

Target structure for every guess row:

`row number | pegs | trailing slot`

- Scored rows: trailing slot = `ScoreBadges`
- Pending row (Master, waiting score): trailing slot = compact `Score` button
- Trailing slot sized so badge columns stay vertically aligned and the button does not grow the row beyond the column content width used for peg sizing

Do not move the control into the column header or above/below the peg stack.

## Components

### `GuessStack.svelte`

- Keep `showAutoScore` / `onAutoScore`; default visible label `Score`.
- Add `autoScoreTitle?: string` and pass it to `Button` as `title`.
- Style the pending trailing control to stay within the badge column budget (compact padding / no wrap blowout).

### `MasterColumns.svelte`

- Do not pass countdown into the visible button label (use default `Score`).
- Continue showing header countdown when `waiting_score` + pending.
- Build `autoScoreTitle` here with the existing `countdown` helper, e.g. `Score this guess now (auto-scores in ${countdown(...)})`.

## Copy / a11y

- Visible: `Score`
- Tooltip: `Score this guess now (auto-scores in Ns)` when pending with deadline; otherwise `Score this guess now`
- Native `title` is enough for v1 (shared-ui `Button` already supports `title`)

## Tests / verification

- Preserve `data-testid="auto-score"`; update any assertions that expect the string `Auto-score`.
- Manual: equal-width Master columns with a pending row — no horizontal scroll; badges align; header timer still ticks; tooltip shows on hover.
- Squish mode: non-focused columns may still scroll; focused column must remain usable without the Score button causing equal-width overflow.

## Out of scope

- Moving Auto-score to the header or top/bottom of the stack
- Custom tooltip component beyond native `title`
- Changing auto-score game logic / deadlines
