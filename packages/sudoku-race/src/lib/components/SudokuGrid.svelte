<script lang="ts">
    import type { CellValidationState } from '#lib/game/validation.js';
    import { findDigitConflicts } from '#lib/game/conflicts.js';
    import type { GridSize } from '#lib/game/constants.js';
    import type { Player } from '#lib/game/types.js';
    import { isTouchLikePointer } from '#lib/client/cellDigitTarget.js';
    import {
        VALIDATION_CORRECT_COLOR,
        VALIDATION_WRONG_COLOR,
        attributionSlot,
        attributionTitle,
        playerBySlot
    } from '#lib/game/cellAttribution.js';

    interface Props {
        board: number[][];
        givens: number[][];
        gridSize: number;
        validation?: CellValidationState[][] | null;
        selectedRow?: number | null;
        selectedCol?: number | null;
        cellCandidates?: Record<string, number[]>;
        cellNotes?: Record<string, string>;
        allowCellNotes?: boolean;
        editable?: boolean;
        showValidationReasons?: boolean;
        allowValidation?: boolean;
        enteredBySlot?: number[][] | null;
        players?: Player[];
        mySlotIndex?: number | null;
        onSelect?: (row: number, col: number) => void;
        onCellPointerDown?: (row: number, col: number, event: PointerEvent) => void;
        onCellPointerUp?: (row: number, col: number, event: PointerEvent) => void;
        onOpenNotes?: (row: number, col: number) => void;
    }

    let {
        board,
        givens,
        gridSize,
        validation = null,
        selectedRow = null,
        selectedCol = null,
        cellCandidates = {},
        cellNotes = {},
        allowCellNotes = false,
        editable = true,
        showValidationReasons = false,
        allowValidation = false,
        enteredBySlot = null,
        players = [],
        mySlotIndex = null,
        onSelect,
        onCellPointerDown,
        onCellPointerUp,
        onOpenNotes
    }: Props = $props();

    const boxSize = $derived(Math.sqrt(gridSize));
    const isCompact = $derived(gridSize === 16);
    const isSmall = $derived(gridSize === 4);
    const noteDigits = $derived(Array.from({ length: gridSize }, (_, i) => i + 1));
    const boxDividerCount = $derived(gridSize / boxSize - 1);
    const boxDividers = $derived(Array.from({ length: boxDividerCount }, (_, i) => i + 1));

    const selectedConflicts = $derived.by(() => {
        if (!showValidationReasons || selectedRow === null || selectedCol === null) {
            return null;
        }
        if (validation?.[selectedRow]?.[selectedCol] !== 'wrong') return null;
        return findDigitConflicts(board, selectedRow, selectedCol, gridSize as GridSize);
    });

    const highlightedPeerKeys = $derived(selectedConflicts?.peerKeys ?? new Set<string>());

    let pulsingKeys = $state<Set<string>>(new Set());
    const pulseTimers = new Map<string, ReturnType<typeof setTimeout>>();
    let prevEnteredBySlot: number[][] | null = null;

    $effect(() => {
        const next = enteredBySlot;
        const prev = prevEnteredBySlot;
        if (next && prev && next.length === prev.length) {
            const len = next.length;
            const added: string[] = [];
            for (let r = 0; r < len; r++) {
                for (let c = 0; c < len; c++) {
                    const n = next[r]?.[c] ?? -1;
                    const p = prev[r]?.[c] ?? -1;
                    if (n >= 0 && n !== p) {
                        added.push(`${r},${c}`);
                    }
                }
            }
            if (added.length > 0) {
                const nextSet = new Set(pulsingKeys);
                for (const key of added) {
                    nextSet.add(key);
                    const existing = pulseTimers.get(key);
                    if (existing) clearTimeout(existing);
                    pulseTimers.set(
                        key,
                        setTimeout(() => {
                            const updated = new Set(pulsingKeys);
                            updated.delete(key);
                            pulsingKeys = updated;
                            pulseTimers.delete(key);
                        }, 1800)
                    );
                }
                pulsingKeys = nextSet;
            }
        }
        prevEnteredBySlot = next ? next.map(row => [...row]) : null;
    });

    function boxDividerOffset(dividerIndex: number): string {
        const k = dividerIndex;
        const gapCount = gridSize - 1;
        const gapBefore = k * boxSize - 1;
        return `calc(${k * boxSize} * (100% - ${gapCount}px) / ${gridSize} + ${gapBefore}px - 2px)`;
    }

    function cellOwnerSlot(row: number, col: number): number | null {
        return attributionSlot(givens, enteredBySlot, row, col);
    }

    function cellOwner(row: number, col: number): Player | undefined {
        const slot = cellOwnerSlot(row, col);
        if (slot === null) return undefined;
        return playerBySlot(players, slot);
    }

    function cellClass(row: number, col: number): string {
        const classes = ['sudoku-cell'];
        if (isCompact) classes.push('sudoku-cell--compact');
        if (givens[row]?.[col]) classes.push('sudoku-cell--given');
        if (selectedRow === row && selectedCol === col) classes.push('sudoku-cell--selected');
        if (highlightedPeerKeys.has(cellKey(row, col))) classes.push('sudoku-cell--conflict-peer');

        const vState = validation?.[row]?.[col];
        if (vState === 'correct') classes.push('sudoku-cell--correct');
        if (vState === 'wrong') classes.push('sudoku-cell--wrong');

        const owner = cellOwner(row, col);
        if (owner && board[row]?.[col]) {
            classes.push('sudoku-cell--attributed');
            if (mySlotIndex !== null && owner.slotIndex === mySlotIndex) {
                classes.push('sudoku-cell--mine');
            } else {
                classes.push('sudoku-cell--theirs');
            }
            if (!allowValidation) {
                classes.push('sudoku-cell--tint-digit');
            }
            if (pulsingKeys.has(cellKey(row, col))) {
                classes.push('sudoku-cell--pulse');
            }
        }

        // Thick box dividers overlay the trailing edge of the last cell in each band.
        if ((col + 1) % boxSize === 0 && col + 1 < gridSize) {
            classes.push('sudoku-cell--box-edge-right');
        }
        if ((row + 1) % boxSize === 0 && row + 1 < gridSize) {
            classes.push('sudoku-cell--box-edge-bottom');
        }

        return classes.join(' ');
    }

    function cellStyle(row: number, col: number): string | undefined {
        const owner = cellOwner(row, col);
        if (!owner || !board[row]?.[col]) return undefined;
        return `--player-color: ${owner.color}`;
    }

    function formatValue(value: number): string {
        if (value === 0) return '';
        if (gridSize === 16 && value > 9) return String.fromCharCode(55 + value);
        return String(value);
    }

    function cellKey(row: number, col: number): string {
        return `${row},${col}`;
    }

    function candidatesForCell(row: number, col: number): number[] {
        return cellCandidates[cellKey(row, col)] ?? [];
    }

    function noteForCell(row: number, col: number): string {
        return cellNotes[cellKey(row, col)] ?? '';
    }

    function canOpenNotes(row: number, col: number): boolean {
        return (
            allowCellNotes &&
            editable &&
            !givens[row]?.[col] &&
            (board[row]?.[col] ?? 0) === 0 &&
            !!onOpenNotes
        );
    }

    function handleOpenNotes(e: MouseEvent, row: number, col: number) {
        e.stopPropagation();
        e.preventDefault();
        if (!canOpenNotes(row, col)) return;
        onSelect?.(row, col);
        onOpenNotes?.(row, col);
    }

    function conflictTitle(row: number, col: number): string | undefined {
        if (!showValidationReasons || validation?.[row]?.[col] !== 'wrong') return undefined;
        const { summary } = findDigitConflicts(board, row, col, gridSize as GridSize);
        return summary || undefined;
    }

    function cellTitle(row: number, col: number): string | undefined {
        return attributionTitle(cellOwner(row, col)?.name, conflictTitle(row, col));
    }

    function cellAriaLabel(row: number, col: number): string {
        const base = `Row ${row + 1} column ${col + 1}`;
        const title = cellTitle(row, col);
        return title ? `${base}. ${title}` : base;
    }

    function selectCell(row: number, col: number) {
        if (!editable || givens[row]?.[col]) return;
        onSelect?.(row, col);
    }

    /**
     * Touch/pen: do not select on pointerdown. iPad can hit a bottom-grid cell
     * on finger-down and still fire the numpad click; committing here would
     * steal the digit. pointerup still selects when the tap ends on the cell
     * (iOS sticky :hover can swallow the compatibility click).
     */
    function handlePointerDown(e: PointerEvent, row: number, col: number) {
        if (!isTouchLikePointer(e)) return;
        onCellPointerDown?.(row, col, e);
    }

    function handlePointerUp(e: PointerEvent, row: number, col: number) {
        if (!isTouchLikePointer(e)) return;
        onCellPointerUp?.(row, col, e);
        selectCell(row, col);
    }
</script>

<div class="sudoku-grid-wrap" class:sudoku-grid-wrap--compact={isCompact} data-testid="sudoku-grid">
    <div
        class="sudoku-grid"
        class:sudoku-grid--compact={isCompact}
        class:sudoku-grid--small={isSmall}
        style="--grid-size: {gridSize}; --box-size: {boxSize}; --validation-correct: {VALIDATION_CORRECT_COLOR}; --validation-wrong: {VALIDATION_WRONG_COLOR}"
    >
        {#each board as row, r}
            {#each row as value, c}
                <div class="sudoku-cell-slot">
                    <button
                        type="button"
                        class={cellClass(r, c)}
                        style={cellStyle(r, c)}
                        disabled={!editable || !!givens[r]?.[c]}
                        aria-pressed={selectedRow === r && selectedCol === c}
                        onpointerdown={e => handlePointerDown(e, r, c)}
                        onpointerup={e => handlePointerUp(e, r, c)}
                        onclick={() => selectCell(r, c)}
                        data-testid="sudoku-cell-{r}-{c}"
                        aria-label={cellAriaLabel(r, c)}
                        title={cellTitle(r, c)}
                    >
                        {#if value !== 0}
                            <span class="sudoku-cell-value">{formatValue(value)}</span>
                        {:else if candidatesForCell(r, c).length > 0}
                            <span
                                class="sudoku-cell-notes"
                                class:sudoku-cell-notes--compact={isCompact}
                                style="--note-cols: {boxSize}"
                                aria-hidden="true"
                            >
                                {#each noteDigits as digit}
                                    <span class="sudoku-cell-note">
                                        {candidatesForCell(r, c).includes(digit) ? formatValue(digit) : ''}
                                    </span>
                                {/each}
                            </span>
                            {#if allowCellNotes && noteForCell(r, c)}
                                <span
                                    class="sudoku-cell-note-indicator"
                                    title={noteForCell(r, c)}
                                    aria-hidden="true"
                                ></span>
                            {/if}
                        {:else if allowCellNotes && noteForCell(r, c)}
                            <span class="sudoku-cell-scratch" title={noteForCell(r, c)}>{noteForCell(r, c)}</span>
                        {/if}
                    </button>
                    {#if canOpenNotes(r, c)}
                        <button
                            type="button"
                            class="sudoku-cell-note-affordance"
                            class:sudoku-cell-note-affordance--visible={selectedRow === r && selectedCol === c}
                            title="Edit cell note"
                            aria-label="Edit cell note for row {r + 1} column {c + 1}"
                            data-testid="sudoku-cell-notes-btn-{r}-{c}"
                            onclick={e => handleOpenNotes(e, r, c)}
                        >
                            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                                <path
                                    fill="currentColor"
                                    d="M11.7 1.3a1 1 0 0 1 1.4 0l1.6 1.6a1 1 0 0 1 0 1.4L6.4 12.6 2 14l1.4-4.4L11.7 1.3zm1.4 2.1L12 2.3 4.8 9.5l-.5 1.7 1.7-.5 7.1-7.3z"
                                />
                            </svg>
                        </button>
                    {/if}
                </div>
            {/each}
        {/each}
        <div class="sudoku-box-lines" aria-hidden="true">
            {#each boxDividers as dividerIndex}
                <div
                    class="sudoku-box-line sudoku-box-line--vertical"
                    style:left={boxDividerOffset(dividerIndex)}
                ></div>
                <div
                    class="sudoku-box-line sudoku-box-line--horizontal"
                    style:top={boxDividerOffset(dividerIndex)}
                ></div>
            {/each}
        </div>
    </div>
</div>

<style>
    .sudoku-grid-wrap {
        width: min(100%, var(--sudoku-board-max, 36rem));
        max-width: min(100%, var(--sudoku-board-max, 36rem));
        margin-inline: auto;
        box-sizing: border-box;
    }

    .sudoku-grid-wrap--compact {
        max-width: min(100%, calc(100svw - 1rem));
        overflow-x: auto;
    }

    .sudoku-grid {
        --line: #52525b;
        --line-strong: #a1a1aa;
        --cell-bg: #27272a;
        --cell-given-bg: #1f1f23;

        --grid-gap: 1px;
        --line-thick: 2px;

        position: relative;
        display: grid;
        grid-template-columns: repeat(var(--grid-size), minmax(0, 1fr));
        gap: var(--grid-gap);
        width: 100%;
        aspect-ratio: 1;
        background: var(--line);
        border: var(--line-thick) solid var(--line-strong);
        box-sizing: border-box;
        touch-action: manipulation;
    }

    .sudoku-cell-slot {
        position: relative;
        min-width: 0;
        min-height: 0;
        aspect-ratio: 1;
    }

    .sudoku-cell-slot .sudoku-cell {
        width: 100%;
        height: 100%;
        aspect-ratio: auto;
    }

    .sudoku-box-lines {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 2;
    }

    .sudoku-box-line {
        position: absolute;
        background: var(--line-strong);
    }

    .sudoku-box-line--vertical {
        top: 0;
        bottom: 0;
        width: var(--line-thick);
    }

    .sudoku-box-line--horizontal {
        left: 0;
        right: 0;
        height: var(--line-thick);
    }

    /* Keep ~2.5rem cells on 16×16 so the wrap scrolls instead of crushing targets. */
    .sudoku-grid--compact {
        min-width: calc(var(--grid-size) * 2.5rem);
    }

    .sudoku-cell {
        container-type: inline-size;
        aspect-ratio: 1;
        min-width: 0;
        min-height: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--cell-bg);
        color: var(--text-primary, #f4f4f5);
        border: none;
        cursor: pointer;
        padding: 0;
        position: relative;
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
        transition:
            background 0.12s ease,
            box-shadow 0.12s ease;
    }

    .sudoku-cell-value {
        font-weight: 600;
        font-size: clamp(1.125rem, 58cqw, 2.5rem);
        line-height: 1;
        position: relative;
        z-index: 1;
    }

    .sudoku-grid--small .sudoku-cell-value {
        font-size: clamp(2rem, 75cqw, 9rem);
    }

    .sudoku-cell-notes {
        display: grid;
        grid-template-columns: repeat(var(--note-cols), minmax(0, 1fr));
        width: 100%;
        height: 100%;
        padding: 1%;
        box-sizing: border-box;
        pointer-events: none;
    }

    .sudoku-cell-note {
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: clamp(0.6rem, 25cqw, 3.9rem);
        color: var(--text-tertiary, #71717b);
        font-weight: 400;
        line-height: 1;
    }

    .sudoku-grid--small .sudoku-cell-note {
        font-size: clamp(0.875rem, 34cqw, 4.5rem);
    }

    .sudoku-cell-notes--compact .sudoku-cell-note {
        font-size: clamp(0.5rem, 12cqw, 2rem);
    }

    .sudoku-cell-scratch {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
        line-clamp: 3;
        overflow: hidden;
        width: 100%;
        height: 100%;
        padding: 8%;
        box-sizing: border-box;
        font-size: clamp(0.45rem, 18cqw, 0.7rem);
        line-height: 1.15;
        color: var(--text-tertiary, #a1a1aa);
        text-align: left;
        word-break: break-word;
        pointer-events: none;
        z-index: 1;
    }

    .sudoku-cell--compact .sudoku-cell-scratch {
        font-size: clamp(0.35rem, 12cqw, 0.55rem);
        -webkit-line-clamp: 2;
        line-clamp: 2;
        padding: 4%;
    }

    .sudoku-cell-note-indicator {
        position: absolute;
        top: 3px;
        right: 3px;
        width: 6px;
        height: 6px;
        border-radius: 999px;
        background: var(--game-accent-primary, #34d399);
        box-shadow: 0 0 0 1px color-mix(in srgb, var(--cell-bg) 40%, transparent);
        z-index: 2;
        pointer-events: none;
    }

    .sudoku-cell-note-affordance {
        position: absolute;
        bottom: 2px;
        right: 2px;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 1.1rem;
        height: 1.1rem;
        padding: 0;
        border: none;
        border-radius: 0.2rem;
        color: var(--text-tertiary, #a1a1aa);
        background: color-mix(in srgb, #18181b 75%, transparent);
        opacity: 0;
        pointer-events: none;
        z-index: 3;
        cursor: pointer;
        transition: opacity 0.12s ease;
    }

    /* Hover-reveal only on real pointers — on iOS, :hover that shows content
       (and enables pointer-events) forces a second tap before click fires. */
    @media (hover: hover) and (pointer: fine) {
        .sudoku-cell-slot:hover .sudoku-cell-note-affordance {
            opacity: 1;
            pointer-events: auto;
        }
    }

    .sudoku-cell-slot:focus-within .sudoku-cell-note-affordance,
    .sudoku-cell-note-affordance--visible {
        opacity: 1;
        pointer-events: auto;
    }

    .sudoku-cell-note-affordance:hover,
    .sudoku-cell-note-affordance:focus-visible {
        color: var(--game-accent-primary, #34d399);
        outline: 2px solid var(--game-accent-primary, #34d399);
        outline-offset: 1px;
    }

    .sudoku-cell--compact ~ .sudoku-cell-note-affordance,
    .sudoku-cell-slot:has(.sudoku-cell--compact) .sudoku-cell-note-affordance {
        width: 0.9rem;
        height: 0.9rem;
    }

    .sudoku-cell--compact .sudoku-cell-note-indicator {
        width: 5px;
        height: 5px;
        top: 2px;
        right: 2px;
    }

    .sudoku-cell--compact .sudoku-cell-value {
        font-size: clamp(0.75rem, 50cqw, 1.25rem);
    }

    .sudoku-cell--given {
        background: var(--cell-given-bg);
        color: var(--text-secondary, #d4d4d8);
        font-weight: 700;
        cursor: default;
    }

    .sudoku-cell--selected {
        background: #3f3f46;
        box-shadow: inset 0 0 0 2px var(--game-accent-primary, #34d399);
        z-index: 1;
    }

    .sudoku-cell--conflict-peer {
        background: color-mix(in srgb, var(--validation-wrong) 28%, var(--cell-bg));
        box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--validation-wrong) 70%, transparent);
        z-index: 1;
    }

    .sudoku-cell--correct {
        color: var(--validation-correct);
    }

    .sudoku-cell--wrong {
        color: var(--validation-wrong);
    }

    .sudoku-cell--attributed {
        --attr-inset: 2px;
        --attr-inset-t: var(--attr-inset);
        --attr-inset-r: var(--attr-inset);
        --attr-inset-b: var(--attr-inset);
        --attr-inset-l: var(--attr-inset);
    }

    .sudoku-cell--attributed.sudoku-cell--mine {
        --attr-inset: 1.5px;
    }

    .sudoku-cell--attributed.sudoku-cell--box-edge-right {
        --attr-inset-r: calc(var(--attr-inset) + var(--line-thick));
    }

    .sudoku-cell--attributed.sudoku-cell--box-edge-bottom {
        --attr-inset-b: calc(var(--attr-inset) + var(--line-thick));
    }

    .sudoku-cell--attributed.sudoku-cell--theirs::after,
    .sudoku-cell--attributed.sudoku-cell--mine::after {
        content: '';
        position: absolute;
        top: var(--attr-inset-t);
        right: var(--attr-inset-r);
        bottom: var(--attr-inset-b);
        left: var(--attr-inset-l);
        border: 3px solid color-mix(in srgb, var(--player-color) 65%, transparent);
        border-radius: 1px;
        pointer-events: none;
        z-index: 1;
        opacity: 0.8;
        box-sizing: border-box;
    }

    .sudoku-cell--attributed.sudoku-cell--mine::after {
        border-width: 4px;
        opacity: 0.9;
    }

    .sudoku-cell--tint-digit:not(.sudoku-cell--correct):not(.sudoku-cell--wrong) {
        color: var(--player-color);
    }

    .sudoku-cell--pulse::after {
        animation: attribution-pulse 1.8s ease-out;
    }

    @keyframes attribution-pulse {
        0% {
            opacity: 1;
            box-shadow: 0 0 0 2px color-mix(in srgb, var(--player-color) 55%, transparent);
        }
        100% {
            opacity: 0.8;
            box-shadow: none;
        }
    }

    @media (hover: hover) and (pointer: fine) {
        .sudoku-cell:not(:disabled):hover {
            background: #3f3f46;
        }
    }

    .sudoku-cell:focus-visible {
        outline: 2px solid var(--game-accent-primary, #34d399);
        outline-offset: -2px;
    }

    .sudoku-cell:disabled:not(.sudoku-cell--given) {
        opacity: 0.5;
        cursor: not-allowed;
    }
</style>
