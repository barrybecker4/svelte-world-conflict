<script lang="ts">
    import type { CellValidationState } from '$lib/game/validation';

    interface Props {
        board: number[][];
        givens: number[][];
        gridSize: number;
        validation?: CellValidationState[][] | null;
        selectedRow?: number | null;
        selectedCol?: number | null;
        cellCandidates?: Record<string, number[]>;
        editable?: boolean;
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
        onSelect
    }: Props = $props();

    const boxSize = $derived(gridSize === 9 ? 3 : 4);
    const isCompact = $derived(gridSize === 16);
    const noteDigits = $derived(Array.from({ length: gridSize }, (_, i) => i + 1));

    function cellClass(row: number, col: number): string {
        const classes = ['sudoku-cell'];
        if (isCompact) classes.push('sudoku-cell--compact');
        if (givens[row]?.[col]) classes.push('sudoku-cell--given');
        if (selectedRow === row && selectedCol === col) classes.push('sudoku-cell--selected');
        if (col % boxSize === boxSize - 1 && col < gridSize - 1) classes.push('sudoku-cell--box-right');
        if (row % boxSize === boxSize - 1 && row < gridSize - 1) classes.push('sudoku-cell--box-bottom');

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

    function handleClick(row: number, col: number) {
        if (!editable || givens[row]?.[col]) return;
        onSelect?.(row, col);
    }
</script>

<div class="sudoku-grid-wrap" class:sudoku-grid-wrap--compact={isCompact} data-testid="sudoku-grid">
    <div
        class="sudoku-grid"
        class:sudoku-grid--compact={isCompact}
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
                    aria-label="Row {r + 1} column {c + 1}"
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
    </div>
</div>

<style>
    .sudoku-grid-wrap {
        width: 100%;
        max-width: min(
            100%,
            calc(100svw - 2rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)),
            44rem
        );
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

        display: grid;
        grid-template-columns: repeat(var(--grid-size), minmax(0, 1fr));
        gap: 1px;
        width: 100%;
        aspect-ratio: 1;
        background: var(--line);
        border: 2px solid var(--line-strong);
        box-sizing: border-box;
        touch-action: manipulation;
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
        font-size: clamp(0.875rem, 12cqw, 1.75rem);
        line-height: 1;
    }

    .sudoku-cell-notes {
        display: grid;
        grid-template-columns: repeat(var(--note-cols), minmax(0, 1fr));
        width: 100%;
        height: 100%;
        padding: 6%;
        box-sizing: border-box;
        pointer-events: none;
    }

    .sudoku-cell-note {
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: clamp(0.35rem, 4.5cqw, 0.6rem);
        color: var(--text-secondary, #a1a1aa);
        font-weight: 500;
        line-height: 1;
    }

    .sudoku-cell-notes--compact .sudoku-cell-note {
        font-size: clamp(0.25rem, 3cqw, 0.45rem);
    }

    .sudoku-cell--compact .sudoku-cell-value {
        font-size: clamp(0.5rem, 8cqw, 0.85rem);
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

    .sudoku-cell--box-right {
        box-shadow: inset -2px 0 0 0 var(--line-strong);
    }

    .sudoku-cell--box-bottom {
        box-shadow: inset 0 -2px 0 0 var(--line-strong);
    }

    .sudoku-cell--selected.sudoku-cell--box-right {
        box-shadow:
            inset 0 0 0 2px var(--game-accent-primary, #34d399),
            inset -2px 0 0 0 var(--line-strong);
    }

    .sudoku-cell--selected.sudoku-cell--box-bottom {
        box-shadow:
            inset 0 0 0 2px var(--game-accent-primary, #34d399),
            inset 0 -2px 0 0 var(--line-strong);
    }

    .sudoku-cell--selected.sudoku-cell--box-right.sudoku-cell--box-bottom {
        box-shadow:
            inset 0 0 0 2px var(--game-accent-primary, #34d399),
            inset -2px 0 0 0 var(--line-strong),
            inset 0 -2px 0 0 var(--line-strong);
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
