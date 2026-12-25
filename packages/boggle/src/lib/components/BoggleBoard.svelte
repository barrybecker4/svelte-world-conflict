<script lang="ts">
    import {
        applyCellDragEnter,
        applyCellTap,
        cellFromPointInset,
        pathIndex,
        type BoardCell,
        type CellRect
    } from '#lib/game/boardPath.js';

    interface Props {
        grid: string[][];
        interactive?: boolean;
        disabled?: boolean;
        selectedPath?: BoardCell[];
        onpathchange?: (path: BoardCell[]) => void;
        /** Fired when a drag gesture ends (release after moving across cells). */
        onpathcomplete?: (path: BoardCell[]) => void;
    }

    let {
        grid,
        interactive = false,
        disabled = false,
        selectedPath = [],
        onpathchange,
        onpathcomplete
    }: Props = $props();

    const size = $derived(grid.length);

    let boardEl: HTMLDivElement | undefined = $state();
    let dragPointerId: number | null = $state(null);
    let dragStart: BoardCell | null = null;
    let dragMoved = $state(false);
    let dragPath: BoardCell[] = $state([]);
    /** Suppress the synthetic click after a pointer gesture. */
    let suppressClick = false;

    /** Live drag path while swiping; otherwise the committed tap path. */
    const displayPath = $derived(dragMoved && dragPath.length > 0 ? dragPath : selectedPath);

    function handleCellClick(r: number, c: number) {
        if (!interactive || disabled || !onpathchange) return;
        if (suppressClick) {
            suppressClick = false;
            return;
        }
        onpathchange(applyCellTap(selectedPath, r, c, size));
    }

    function collectCellRects(): CellRect[][] {
        if (!boardEl) return [];
        const rects: CellRect[][] = [];
        for (let r = 0; r < size; r++) {
            const row: CellRect[] = [];
            for (let c = 0; c < size; c++) {
                const el = boardEl.querySelector(`[data-cell-r="${r}"][data-cell-c="${c}"]`) as HTMLElement | null;
                if (!el) {
                    row.push({ left: 0, top: 0, width: 0, height: 0 });
                    continue;
                }
                const box = el.getBoundingClientRect();
                row.push({ left: box.left, top: box.top, width: box.width, height: box.height });
            }
            rects.push(row);
        }
        return rects;
    }

    function pathsEqual(a: BoardCell[], b: BoardCell[]): boolean {
        return a.length === b.length && a.every((p, i) => p.r === b[i]?.r && p.c === b[i]?.c);
    }

    function handlePointerDown(e: PointerEvent, r: number, c: number) {
        if (!interactive || disabled || !onpathchange) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        dragPointerId = e.pointerId;
        dragStart = { r, c };
        dragMoved = false;
        dragPath = [];
        // Capture on the board so the start cell does not keep :hover/:active for the whole drag.
        boardEl?.setPointerCapture?.(e.pointerId);
    }

    function handlePointerMove(e: PointerEvent) {
        if (dragPointerId === null || e.pointerId !== dragPointerId || !onpathchange || !dragStart) return;
        const cell = cellFromPointInset(e.clientX, e.clientY, collectCellRects());
        if (!cell) return;
        if (cell.r === dragStart.r && cell.c === dragStart.c && !dragMoved) return;

        if (!dragMoved) {
            dragMoved = true;
            dragPath = applyCellDragEnter([], dragStart.r, dragStart.c, size);
            // Sync the start letter into the input/parent path immediately.
            onpathchange(dragPath);
        }

        const next = applyCellDragEnter(dragPath, cell.r, cell.c, size);
        if (!pathsEqual(next, dragPath)) {
            dragPath = next;
            onpathchange(dragPath);
        }
    }

    function endPointerGesture(e: PointerEvent) {
        if (dragPointerId === null || e.pointerId !== dragPointerId) return;
        const start = dragStart;
        const wasMoved = dragMoved;
        const completedPath = dragPath;
        const isCancel = e.type === 'pointercancel';
        if (boardEl?.hasPointerCapture?.(e.pointerId)) {
            boardEl.releasePointerCapture(e.pointerId);
        }
        dragPointerId = null;
        dragStart = null;
        dragMoved = false;
        dragPath = [];
        suppressClick = true;

        if (wasMoved) {
            if (!isCancel && completedPath.length > 0) {
                onpathcomplete?.(completedPath);
            }
            return;
        }

        if (start && onpathchange) {
            onpathchange(applyCellTap(selectedPath, start.r, start.c, size));
        }
    }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
    class="board"
    role="group"
    aria-label="Letter board"
    data-testid="boggle-board"
    style:--board-size={size}
    bind:this={boardEl}
    onpointermove={handlePointerMove}
    onpointerup={endPointerGesture}
    onpointercancel={endPointerGesture}
>
    {#each grid as row, r}
        {#each row as cell, c}
            {@const pathIdx = pathIndex(displayPath, r, c)}
            {@const isSelected = pathIdx >= 0}
            {#if interactive}
                <button
                    type="button"
                    class="cell interactive"
                    class:selected={isSelected}
                    class:last-selected={isSelected && pathIdx === displayPath.length - 1}
                    {disabled}
                    aria-label="{cell}{isSelected ? `, letter ${pathIdx + 1} in word` : ''}"
                    data-testid="boggle-cell-{r}-{c}"
                    data-cell-r={r}
                    data-cell-c={c}
                    onclick={() => handleCellClick(r, c)}
                    onpointerdown={e => handlePointerDown(e, r, c)}
                >
                    <span class="letter">{cell}</span>
                </button>
            {:else}
                <div class="cell" data-testid="boggle-cell-{r}-{c}">
                    <span class="letter">{cell}</span>
                </div>
            {/if}
        {/each}
    {/each}
</div>

<style>
    .board {
        --board-gap: clamp(0.15rem, 1vw, 0.4rem);
        display: grid;
        grid-template-columns: repeat(var(--board-size, 4), minmax(0, 1fr));
        gap: var(--board-gap);
        flex-shrink: 1;
        min-width: 0;
        width: min(100%, var(--board-max, 100%));
        max-width: 100%;
        aspect-ratio: 1;
        margin-inline: auto;
        box-sizing: border-box;
        touch-action: none;
    }

    .cell {
        container-type: inline-size;
        aspect-ratio: 1;
        min-width: 0;
        min-height: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        background: linear-gradient(145deg, #27272a, #18181b);
        border: 1px solid #52525b;
        border-radius: clamp(0.25rem, 3vw, 0.75rem);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
    }

    .cell.interactive {
        padding: 0;
        cursor: pointer;
        touch-action: none;
        -webkit-tap-highlight-color: transparent;
        transition:
            background 0.12s ease,
            border-color 0.12s ease,
            box-shadow 0.12s ease;
        user-select: none;
    }

    .cell.interactive:not(:disabled):hover {
        border-color: #71717a;
    }

    .cell.interactive:not(:disabled):active {
        transform: scale(0.97);
    }

    .cell.interactive:focus-visible {
        outline: 2px solid var(--game-accent-primary, #a78bfa);
        outline-offset: 2px;
    }

    .cell.interactive:disabled {
        cursor: not-allowed;
        opacity: 0.65;
    }

    /* Selected must beat :hover — pointer capture can leave :hover on the start cell. */
    .cell.interactive.selected,
    .cell.interactive.selected:hover,
    .cell.interactive.selected:active {
        background: linear-gradient(145deg, #3f3f46, #27272a);
        border-color: var(--game-accent-primary, #a78bfa);
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.12),
            0 0 0 1px color-mix(in srgb, var(--game-accent-primary, #a78bfa) 35%, transparent);
        transform: none;
    }

    .cell.interactive.last-selected,
    .cell.interactive.last-selected:hover,
    .cell.interactive.last-selected:active {
        background: linear-gradient(145deg, #52525b, #3f3f46);
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.16),
            0 0 0 2px var(--game-accent-primary, #a78bfa);
        transform: none;
    }

    .letter {
        font-size: clamp(0.7rem, 48cqi, 3.5rem);
        font-weight: 800;
        line-height: 1;
        letter-spacing: 0;
        color: #ffffff;
        text-transform: uppercase;
        max-width: 100%;
        text-align: center;
        overflow: hidden;
        pointer-events: none;
    }

    @media (min-width: 1025px) {
        .board {
            --board-gap: 0.4rem;
        }

        .letter {
            font-size: clamp(1rem, 48cqi, 7rem);
        }
    }
</style>
