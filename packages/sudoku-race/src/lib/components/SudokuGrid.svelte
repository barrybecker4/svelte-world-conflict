<script lang="ts">
    import type { CellValidationState } from '$lib/game/validation';
    import { findDigitConflicts } from '$lib/game/conflicts';
    import type { GridSize } from '$lib/game/constants';

    interface Props {
        board: number[][];
        givens: number[][];
        gridSize: number;
        validation?: CellValidationState[][] | null;
        selectedRow?: number | null;
        selectedCol?: number | null;
        cellCandidates?: Record<string, number[]>;
        editable?: boolean;
        showValidationReasons?: boolean;
        onSelect?: (row: number, col: number) => void;
    }

    let {
        board,
        givens,
        gridSize,
        validation = null,
        selectedRow = null,
        selectedCol = null,
        cellCandidates = {},
        editable = true,
        showValidationReasons = false,
        onSelect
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

    function boxDividerOffset(dividerIndex: number): string {
        const k = dividerIndex;
        const gapCount = gridSize - 1;
        const gapBefore = k * boxSize - 1;
        return `calc(${k * boxSize} * (100% - ${gapCount}px) / ${gridSize} + ${gapBefore}px - 2px)`;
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

        return classes.join(' ');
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

    function conflictTitle(row: number, col: number): string | undefined {
        if (!showValidationReasons || validation?.[row]?.[col] !== 'wrong') return undefined;
        const { summary } = findDigitConflicts(board, row, col, gridSize as GridSize);
        return summary || undefined;
    }

    function cellAriaLabel(row: number, col: number): string {
        const base = `Row ${row + 1} column ${col + 1}`;
        const title = conflictTitle(row, col);
        return title ? `${base}. ${title}` : base;
    }

    function handleClick(row: number, col: number) {
        if (!editable || givens[row]?.[col]) return;
        onSelect?.(row, col);
    }
</script>

<div class="sudoku-grid-wrap" class:sudoku-grid-wrap--compact={isCompact} data-testid="sudoku-grid">
    <div
        class="sudoku-grid"
        class:sudoku-grid--compact={isCompact}
        class:sudoku-grid--small={isSmall}
        style="--grid-size: {gridSize}; --box-size: {boxSize}"
    >
        {#each board as row, r}
            {#each row as value, c}
                <button
                    type="button"
                    class={cellClass(r, c)}
                    disabled={!editable || !!givens[r]?.[c]}
                    onclick={() => handleClick(r, c)}
                    data-testid="sudoku-cell-{r}-{c}"
                    aria-label={cellAriaLabel(r, c)}
                    title={conflictTitle(r, c)}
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
                    {/if}
                </button>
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

    .sudoku-grid--compact {
        min-width: min(100%, 20rem);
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
        -webkit-tap-highlight-color: transparent;
        transition:
            background 0.12s ease,
            box-shadow 0.12s ease;
    }

    .sudoku-cell-value {
        font-weight: 600;
        font-size: clamp(1.125rem, 58cqw, 2.5rem);
        line-height: 1;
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
        background: color-mix(in srgb, var(--color-error, #ef4444) 28%, var(--cell-bg));
        box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--color-error, #ef4444) 70%, transparent);
        z-index: 1;
    }

    .sudoku-cell--correct {
        color: var(--color-success, #22c55e);
    }

    .sudoku-cell--wrong {
        color: var(--color-error, #ef4444);
    }

    .sudoku-cell:not(:disabled):hover {
        background: #3f3f46;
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
