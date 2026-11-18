# Code Cracker Per-Slot Color Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace shared palette painting with a per-slot color popover for Master secret lock and Guesser guess compose.

**Architecture:** Add package-local `ColorSlotPicker.svelte` (slot buttons + one anchored swatch listbox). Embed it in `GuessComposer` and `MasterSecretBar`; remove palette rows and selected-slot paint state from those consumers.

**Tech Stack:** Svelte 5 runes, Code Cracker `PALETTE` / `ColorIndex`, existing Vitest + Playwright smoke (no new component-test harness).

## Global Constraints

- Scope: both Master secret bar and Guesser composer (`packages/code-cracker` only).
- Palette row removed; colors only via per-slot popover.
- No clear-to-empty in v1.
- Not a `shared-ui` primitive.
- Keep `submit-guess` / `lock-secret`; Guesser slots `compose-slot-{i}`; Master slots `secret-slot-{i}`; open options `palette-{c}`.
- Commit only if the user explicitly asks.

## File map

| File | Role |
| ---- | ---- |
| `packages/code-cracker/src/lib/components/ColorSlotPicker.svelte` | Shared slot + popover UI |
| `packages/code-cracker/src/lib/components/GuessComposer.svelte` | Embed picker; keep Submit |
| `packages/code-cracker/src/lib/components/MasterSecretBar.svelte` | Embed picker for unlocked draft; keep Lock / Show-Hide |
| `packages/code-cracker/src/lib/tutorialContent.ts` | Mention click-position → color menu |

---

### Task 1: Add `ColorSlotPicker`

**Files:**
- Create: `packages/code-cracker/src/lib/components/ColorSlotPicker.svelte`

**Interfaces:**
- Consumes: `PALETTE` from `$lib/game/constants`, `ColorIndex` from `$lib/game/types`
- Produces: component props:
  - `positions: number`
  - `numColors: number`
  - `value: (ColorIndex \| null)[]`
  - `disabled?: boolean` (default false)
  - `busy?: boolean` (default false)
  - `testidPrefix?: string` (default `'compose'` → slots `{prefix}-slot-{i}`)
  - `onChange: (next: (ColorIndex \| null)[]) => void`

- [x] **Step 1: Create the component**

Implement:

- Row of circular slot buttons; empty slots use dark fill; filled use `PALETTE[color]`.
- Click slot toggles `openIndex` (same slot closes).
- When `openIndex !== null`, render a popover under that slot (absolute under a relatively positioned slot wrapper) with `numColors` swatch buttons, `role="listbox"` / `role="option"`, `data-testid={`palette-${c}`}`.
- Slot: `aria-haspopup="listbox"`, `aria-expanded={openIndex === i}`, `data-testid={`${testidPrefix}-slot-${i}`}`.
- Pick swatch → `onChange` with that index updated → `openIndex = null`.
- `disabled || busy`: no open; `$effect` clears `openIndex` when disabled/busy becomes true.
- Document `pointerdown` outside root + `Escape` closes popover.
- ~2rem slots/swatches; active open slot uses accent outline; `:focus-visible` ring.

- [x] **Step 2: Typecheck package**

Run: `npm run check -w code-cracker`

Expected: no errors related to `ColorSlotPicker`.

---

### Task 2: Wire `GuessComposer`

**Files:**
- Modify: `packages/code-cracker/src/lib/components/GuessComposer.svelte`

**Interfaces:**
- Consumes: `ColorSlotPicker` from Task 1
- Produces: same external props (`positions`, `numColors`, `disabled`, `busy`, `onSubmit`); internal peg state via picker `onChange`

- [x] **Step 1: Replace palette UI with picker**

- Keep `pegs` state and `$effect` reset on `positions`.
- Remove `selected`, `paint`, `pickColor`, and the palette markup.
- Render `<ColorSlotPicker positions={positions} numColors={numColors} value={pegs} {disabled} {busy} testidPrefix="compose" onChange={v => (pegs = v)} />`.
- Keep Submit button + `complete` derived + `data-testid="guess-composer"` / `submit-guess`.

- [x] **Step 2: Typecheck**

Run: `npm run check -w code-cracker`

Expected: pass for GuessComposer.

---

### Task 3: Wire `MasterSecretBar`

**Files:**
- Modify: `packages/code-cracker/src/lib/components/MasterSecretBar.svelte`

**Interfaces:**
- Consumes: `ColorSlotPicker` from Task 1
- Produces: unlocked editable branch uses picker with `testidPrefix="secret"`; Lock still calls `onLock(draft as ColorIndex[])`

- [x] **Step 1: Replace draft + palette with picker**

- Remove `selected` and `paint`.
- In `{:else if canEdit}` branch, replace draft slot buttons + palette with:

```svelte
<ColorSlotPicker
    positions={options.positions}
    numColors={options.numColors}
    value={draft}
    disabled={!canEdit || locked}
    {busy}
    testidPrefix="secret"
    onChange={v => (draft = v)}
/>
```

- Keep Lock secret button and locked Show/Hide UI unchanged.

- [x] **Step 2: Typecheck**

Run: `npm run check -w code-cracker`

Expected: pass.

---

### Task 4: Tutorial copy + verify

**Files:**
- Modify: `packages/code-cracker/src/lib/tutorialContent.ts`

- [x] **Step 1: Update Guessing card**

Change first bullet to say players click a position and choose a color from the menu, then Submit / Lock as appropriate. Keep scoring sentence.

Example:

```ts
'Click each position and pick a color from the menu. Fill every position, then <strong>Submit</strong> (Guessers) or <strong>Lock secret</strong> (Master). The Master (or auto-score timer) scores each guess row.',
```

- [x] **Step 2: Run unit tests + check**

Run: `npm test -w code-cracker && npm run check -w code-cracker`

Expected: all pass.

- [ ] **Step 3: Commit** (only if user requests)

```bash
git add packages/code-cracker/src/lib/components/ColorSlotPicker.svelte \
  packages/code-cracker/src/lib/components/GuessComposer.svelte \
  packages/code-cracker/src/lib/components/MasterSecretBar.svelte \
  packages/code-cracker/src/lib/tutorialContent.ts \
  docs/superpowers/plans/2026-11-17-code-cracker-color-slot-picker.md
git commit -m "$(cat <<'EOF'
Add per-slot color picker for Code Cracker guesses and secrets.

EOF
)"
```
