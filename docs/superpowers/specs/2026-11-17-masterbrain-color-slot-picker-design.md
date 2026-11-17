# Masterbrain per-slot color picker

Date: 2026-11-17  
Package: `packages/masterbrain`  
Status: approved for planning

## Goal

Replace the “select slot, then click a shared palette” flow with a **per-slot color dropdown** for both Master secret locking and Guesser guess composition.

## Decisions

| Topic | Choice |
| ----- | ------ |
| Scope | Master secret bar **and** Guesser guess composer |
| Interaction | Click slot → popover of available colors → pick fills that slot |
| Palette row | Removed; colors only via per-slot popover |
| Clear empty | Not in v1; change color only by picking another swatch |
| Shared UI | New Masterbrain-local `ColorSlotPicker.svelte` (not a `shared-ui` primitive) |
| Approach | Shared popover component embedded by both consumers |

## Interaction

1. Click an empty or filled slot to open a compact popover anchored under that slot.
2. Popover shows `numColors` swatches from the match palette.
3. Click a swatch → set that slot’s color and close the popover.
4. Click the same slot again, press Escape, or click outside → close without changing.
5. Only one popover open at a time.
6. Submit guess / Lock secret still require every slot filled (unchanged rules).

## Components

### `ColorSlotPicker.svelte`

Path: `packages/masterbrain/src/lib/components/ColorSlotPicker.svelte`

Props (conceptual):

- `positions: number`
- `numColors: number`
- `value: (ColorIndex | null)[]`
- `disabled?: boolean` / `busy?: boolean`
- `onChange: (next: (ColorIndex | null)[]) => void`
- optional `testidPrefix` for slot / option test ids

Behavior:

- Renders `positions` slot buttons (circular pegs).
- Tracks `openIndex`; renders one popover of swatch buttons when open.
- Does not own Submit / Lock / Show-Hide chrome.

### Consumers

- `GuessComposer.svelte` — drop palette + selected-slot paint; embed picker; keep Submit.
- `MasterSecretBar.svelte` — same for draft secret; keep Lock secret and Show/Hide when locked.

## Accessibility

- Slot: `aria-haspopup="listbox"`, `aria-expanded`.
- Popover: `role="listbox"`; swatches: `role="option"`.
- ~2rem touch targets; visible `:focus-visible` rings consistent with shared-ui / game accent.

## Disabled / edge cases

- Guesser: picker disabled until secret locked, while `busy`, or when board is not `active`.
- Master: picker disabled when not `canEdit`, when already locked, or while `busy`.
- If parent becomes disabled while open, close the popover.

## Testids

- Preserve or map slot buttons: Guesser `compose-slot-{i}`; Master secret slots similarly identifiable.
- Color options in the open popover: stable ids such as `palette-{c}` or `color-option-{c}` (pick one in implementation and update E2E helpers accordingly).
- Keep `submit-guess` and `lock-secret`.

## Verification

- Update any smoke / helpers that assume “select slot then click shared palette row.”
- Manual: Master locks secret via slot popovers; Guesser submits a full guess the same way.
- Existing unit tests for scoring/logic unchanged; UI change only.

## Out of scope

- Drag-and-drop of colors
- Clearing a slot back to empty
- Promoting the picker into `shared-ui`
- Changing scoring, lock API, or submit API contracts
