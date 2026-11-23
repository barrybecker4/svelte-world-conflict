# Warfront Spawn-Pad Hover Tooltip Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show an immediate styled tooltip with player name (and team in Teams mode) when hovering an occupied spawn pad in Warfront config.

**Architecture:** Pure `spawnPadTooltipText` helper for tip copy; `ArenaSpawnPreview.svelte` tracks `hoveredPad` and renders one floating tip in the overlay, flipped below the pad when near the top edge.

**Tech Stack:** Svelte 5 runes, Vitest, existing `teamLabel` / `PlayerSlot` types.

## Global Constraints

- Work on current `master` locally — no feature branch, no worktree
- FFA: name only; Teams: `Name · Team X`; empty pads: no tip
- Do not use native `title` or shared-ui `data-tooltip` / dismissible `Tooltip`
- Tip must clear while dragging; keep pad `cursor: grab`

---

### Task 1: `spawnPadTooltipText` helper + unit tests

**Files:**
- Create: `packages/warfront/src/lib/game/ui/spawnPadTooltip.ts`
- Create: `packages/warfront/src/lib/game/ui/spawnPadTooltip.test.ts`

**Interfaces:**
- Produces: `spawnPadTooltipText(slot: PlayerSlot, matchMode: MatchMode): string`
- Display name: `slot.name`, else `AI ${slot.slotIndex + 1}` if `type === 'AI'`, else `Player ${slot.slotIndex + 1}`
- Teams: append ` · ${teamLabel(slot.teamId ?? slot.slotIndex)}` via existing `teamLabel`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { spawnPadTooltipText } from './spawnPadTooltip.js';

const set: PlayerSlot = { slotIndex: 0, type: 'Set', name: 'Barry', teamId: 0 };
const ai: PlayerSlot = { slotIndex: 2, type: 'AI', teamId: 1 };
const open: PlayerSlot = { slotIndex: 3, type: 'Open', teamId: 0 };

describe('spawnPadTooltipText', () => {
    it('FFA uses display name only', () => {
        expect(spawnPadTooltipText(set, 'ffa')).toBe('Barry');
        expect(spawnPadTooltipText(ai, 'ffa')).toBe('AI 3');
        expect(spawnPadTooltipText(open, 'ffa')).toBe('Player 4');
    });

    it('Teams appends team label', () => {
        expect(spawnPadTooltipText(set, 'teams')).toBe('Barry · Team A');
        expect(spawnPadTooltipText(ai, 'teams')).toBe('AI 3 · Team B');
    });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -w warfront -- src/lib/game/ui/spawnPadTooltip.test.ts`

Expected: FAIL (module not found)

- [ ] **Step 3: Write minimal implementation**

```ts
import type { MatchMode, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { teamLabel } from '#lib/game/teams/teams.js';

function displayName(slot: PlayerSlot): string {
    if (slot.name) return slot.name;
    if (slot.type === 'AI') return `AI ${slot.slotIndex + 1}`;
    return `Player ${slot.slotIndex + 1}`;
}

export function spawnPadTooltipText(slot: PlayerSlot, matchMode: MatchMode): string {
    const name = displayName(slot);
    if (matchMode !== 'teams') return name;
    return `${name} · ${teamLabel(slot.teamId ?? slot.slotIndex)}`;
}
```

- [ ] **Step 4: Run tests — expect PASS**

Run: `npm run test -w warfront -- src/lib/game/ui/spawnPadTooltip.test.ts`

- [ ] **Step 5: Commit**

```bash
git add packages/warfront/src/lib/game/ui/spawnPadTooltip.ts packages/warfront/src/lib/game/ui/spawnPadTooltip.test.ts
git commit -m "Add spawn pad tooltip text helper for Warfront config."
```

---

### Task 2: Hover tip UI in `ArenaSpawnPreview`

**Files:**
- Modify: `packages/warfront/src/lib/components/configuration/ArenaSpawnPreview.svelte`

**Interfaces:**
- Consumes: `spawnPadTooltipText(slot, matchMode)`
- Produces: visual tip with `data-testid="spawn-pad-tooltip"`; enriched `aria-label` on pads

- [ ] **Step 1: Wire hover state and tip text**

- Import `spawnPadTooltipText`
- Add `hoveredPad = $state<number | null>(null)`
- On occupied pad: `onpointerenter={() => { if (dragFromPad === null) hoveredPad = i }}`, `onpointerleave={() => { if (hoveredPad === i) hoveredPad = null }}`
- Clear `hoveredPad` in `onPadPointerDown` (when drag starts) and existing `onpointercancel`
- Derive tip: if `hoveredPad !== null` and occupant exists and `dragFromPad === null`, text = `spawnPadTooltipText(occupant, matchMode)`, pad coords from `pads[hoveredPad]`
- Flip below when `pad.fy < 0.12` (near top)
- Enrich `aria-label` with tip text when occupied

- [ ] **Step 2: Render floating tip**

Inside overlay, after pads / ghost:

```svelte
{#if tip}
    <div
        class="pad-tooltip"
        class:below={tip.below}
        role="tooltip"
        data-testid="spawn-pad-tooltip"
        style="left: {tip.fx * 100}%; top: {tip.fy * 100}%;"
    >
        {tip.text}
    </div>
{/if}
```

Styles (approx):

```css
.pad-tooltip {
    position: absolute;
    z-index: 3;
    transform: translate(-50%, calc(-100% - 0.45rem));
    padding: 0.35rem 0.5rem;
    border-radius: 6px;
    border: 1px solid #475569;
    background: rgba(15, 23, 42, 0.97);
    color: #f8fafc;
    font-size: 0.7rem;
    font-weight: 600;
    white-space: nowrap;
    pointer-events: none;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
}
.pad-tooltip.below {
    transform: translate(-50%, 0.45rem);
}
```

- [ ] **Step 3: Re-run helper unit tests**

Run: `npm run test -w warfront -- src/lib/game/ui/spawnPadTooltip.test.ts`

- [ ] **Step 4: Commit**

```bash
git add packages/warfront/src/lib/components/configuration/ArenaSpawnPreview.svelte
git commit -m "Show styled spawn-pad hover tip with name and team."
```

---

## Self-review

- Spec coverage: behavior table, floating tip, flip, drag clear, aria, unit tests — all tasked
- No placeholders
- Helper signature consistent across tasks
