# Code Cracker End-game Winner Column Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On match complete with a winner, auto-focus the winner’s Master column once and mark Winner (success green) on that column and GuesserNav row without reordering.

**Architecture:** Extract pure helpers for “who is the winner seat” and “what focusedSlot becomes after apply.” Wire `applyGame` for one-shot focus on transition into `COMPLETED`. Add `winner` chrome in `MasterColumns` and `GuesserNav` from game state.

**Tech Stack:** Svelte 5, TypeScript, Vitest (`npm test -w code-cracker`)

## Global Constraints

- Scope: `packages/code-cracker` only.
- Column order unchanged.
- Auto-focus only on transition into `COMPLETED` with `winnerSlotIndex != null` (including first load of an already-completed game); do not re-force on later completed refreshes.
- Winner styling independent of focus; reuse success/solved green.
- Visible copy: `Winner`. Test hook: `data-winner="true"` on winner column section and nav button.
- Commit only if the user explicitly asks.

## File map

| File | Role |
| ---- | ---- |
| `packages/code-cracker/src/lib/client/winnerPresentation.ts` | Pure: winner seat + next focused slot |
| `packages/code-cracker/src/lib/client/winnerPresentation.test.ts` | Unit tests for helpers |
| `packages/code-cracker/src/routes/game/[gameId]/+page.svelte` | Call helpers in `applyGame` |
| `packages/code-cracker/src/lib/components/MasterColumns.svelte` | Winner column class + chip + `data-winner` |
| `packages/code-cracker/src/lib/components/GuesserNav.svelte` | Winner row class + meta + `data-winner` |

---

### Task 1: Winner presentation helpers

**Files:**
- Create: `packages/code-cracker/src/lib/client/winnerPresentation.ts`
- Create: `packages/code-cracker/src/lib/client/winnerPresentation.test.ts`

**Interfaces:**
- Produces:
  - `winnerSeatIndex(input: { status: string; winnerSlotIndex: number | null; noWinner: boolean }): number | null`
  - `nextFocusedSlot(input: { previousStatus: string | null; status: string; winnerSlotIndex: number | null; noWinner: boolean; focusedSlot: number | null; boards: { slotIndex: number; status: string }[] }): number | null`

- [x] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { nextFocusedSlot, winnerSeatIndex } from './winnerPresentation.js';

describe('winnerSeatIndex', () => {
    it('returns winner when completed with a winner', () => {
        expect(
            winnerSeatIndex({ status: 'COMPLETED', winnerSlotIndex: 2, noWinner: false })
        ).toBe(2);
    });

    it('returns null when noWinner or not completed', () => {
        expect(
            winnerSeatIndex({ status: 'COMPLETED', winnerSlotIndex: null, noWinner: true })
        ).toBeNull();
        expect(
            winnerSeatIndex({ status: 'ACTIVE', winnerSlotIndex: 2, noWinner: false })
        ).toBeNull();
    });
});

describe('nextFocusedSlot', () => {
    const boards = [
        { slotIndex: 1, status: 'active' },
        { slotIndex: 2, status: 'solved' }
    ];

    it('focuses winner on transition into completed', () => {
        expect(
            nextFocusedSlot({
                previousStatus: 'ACTIVE',
                status: 'COMPLETED',
                winnerSlotIndex: 2,
                noWinner: false,
                focusedSlot: 1,
                boards
            })
        ).toBe(2);
    });

    it('focuses winner on first load of completed game', () => {
        expect(
            nextFocusedSlot({
                previousStatus: null,
                status: 'COMPLETED',
                winnerSlotIndex: 2,
                noWinner: false,
                focusedSlot: null,
                boards
            })
        ).toBe(2);
    });

    it('does not re-force winner on later completed refresh', () => {
        expect(
            nextFocusedSlot({
                previousStatus: 'COMPLETED',
                status: 'COMPLETED',
                winnerSlotIndex: 2,
                noWinner: false,
                focusedSlot: 1,
                boards
            })
        ).toBe(1);
    });

    it('uses pending then first board when focused is null during play', () => {
        expect(
            nextFocusedSlot({
                previousStatus: 'ACTIVE',
                status: 'ACTIVE',
                winnerSlotIndex: null,
                noWinner: false,
                focusedSlot: null,
                boards: [
                    { slotIndex: 1, status: 'active' },
                    { slotIndex: 2, status: 'waiting_score' }
                ]
            })
        ).toBe(2);
    });
});
```

- [x] **Step 2: Run tests — expect fail**

Run: `npm test -w code-cracker -- src/lib/client/winnerPresentation.test.ts`

Expected: fail (module missing).

- [x] **Step 3: Implement helpers**

```ts
export function winnerSeatIndex(input: {
    status: string;
    winnerSlotIndex: number | null;
    noWinner: boolean;
}): number | null {
    if (input.status !== 'COMPLETED' || input.noWinner) return null;
    return input.winnerSlotIndex;
}

export function nextFocusedSlot(input: {
    previousStatus: string | null;
    status: string;
    winnerSlotIndex: number | null;
    noWinner: boolean;
    focusedSlot: number | null;
    boards: { slotIndex: number; status: string }[];
}): number | null {
    const enteringCompleted =
        input.previousStatus !== 'COMPLETED' && input.status === 'COMPLETED';
    if (enteringCompleted && !input.noWinner && input.winnerSlotIndex != null) {
        return input.winnerSlotIndex;
    }
    if (input.focusedSlot !== null) return input.focusedSlot;
    const pending = input.boards.find(b => b.status === 'waiting_score');
    return pending?.slotIndex ?? input.boards[0]?.slotIndex ?? null;
}
```

- [x] **Step 4: Run tests — expect pass**

Run: `npm test -w code-cracker -- src/lib/client/winnerPresentation.test.ts`

Expected: PASS

---

### Task 2: Wire `applyGame` focus

**Files:**
- Modify: `packages/code-cracker/src/routes/game/[gameId]/+page.svelte`

**Interfaces:**
- Consumes: `nextFocusedSlot` from Task 1

- [x] **Step 1: Use helper in `applyGame`**

Before mutating `game`, capture `previousStatus = game?.status ?? null`. Replace the `if (focusedSlot === null) { ... }` block with:

```ts
focusedSlot = nextFocusedSlot({
    previousStatus,
    status: data.status,
    winnerSlotIndex: data.codeCracker.winnerSlotIndex,
    noWinner: data.codeCracker.noWinner,
    focusedSlot,
    boards: data.codeCracker.boards
});
```

Keep phase updates and the rest of `applyGame` unchanged.

- [x] **Step 2: Typecheck**

Run: `npm run check -w code-cracker`

Expected: no errors for the page. (Pre-existing unrelated check errors remain.)

---

### Task 3: MasterColumns winner chrome

**Files:**
- Modify: `packages/code-cracker/src/lib/components/MasterColumns.svelte`

**Interfaces:**
- Consumes: `winnerSeatIndex` from Task 1; `game: GameRecord`

- [x] **Step 1: Mark winner column**

```ts
const winnerSlot = $derived(
    winnerSeatIndex({
        status: game.status,
        winnerSlotIndex: game.codeCracker.winnerSlotIndex,
        noWinner: game.codeCracker.noWinner
    })
);
```

In the each loop, `isWinner = winnerSlot === board.slotIndex`. On `<section class="col">`: `class:winner={isWinner}` and `data-winner={isWinner ? 'true' : undefined}`. In the head button, if winner, render `<span class="winner-chip">Winner</span>`.

Styles (success green, independent of `.focused`):

```css
.col.winner {
    border-color: rgb(34 197 94 / 0.65);
    background: rgb(34 197 94 / 0.12);
}
.winner-chip {
    font-size: 0.7rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #4ade80;
}
```

- [x] **Step 2: Typecheck**

Run: `npm run check -w code-cracker`

Expected: pass for MasterColumns.

---

### Task 4: GuesserNav winner chrome

**Files:**
- Modify: `packages/code-cracker/src/lib/components/GuesserNav.svelte`

**Interfaces:**
- Consumes: `winnerSeatIndex` from Task 1; existing `game` prop

- [x] **Step 1: Mark winner row**

```ts
const winnerSlot = $derived(
    winnerSeatIndex({
        status: game.status,
        winnerSlotIndex: game.codeCracker.winnerSlotIndex,
        noWinner: game.codeCracker.noWinner
    })
);
```

On the row button: `class:winner={winnerSlot === row.slotIndex}` and `data-winner={winnerSlot === row.slotIndex ? 'true' : undefined}`. In meta, if winner, `<span class="winner-label">Winner</span>`.

Styles — extend solved cue for winner (stronger green inset ok):

```css
.row.winner {
    box-shadow: inset 3px 0 0 #22c55e;
    background: rgb(34 197 94 / 0.12);
}
.winner-label {
    color: #4ade80;
    font-weight: 700;
}
```

- [x] **Step 2: Typecheck + unit tests**

Run: `npm run check -w code-cracker && npm test -w code-cracker -- src/lib/client/winnerPresentation.test.ts`

Expected: PASS (`winnerPresentation` 6/6; package check has pre-existing unrelated errors)

---

## Spec coverage

| Spec item | Task |
| --------- | ---- |
| One-shot auto-focus on enter completed | 1–2 |
| Winner styling independent of focus | 3–4 |
| Master column + GuesserNav | 3–4 |
| No reorder / no-winner skip | 1 |
| `data-winner` + `Winner` copy | 3–4 |
