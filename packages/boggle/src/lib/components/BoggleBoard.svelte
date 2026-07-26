<script lang="ts">
    import { applyCellDragEnter, applyCellTap, pathIndex, type BoardCell } from '$lib/game/boardPath';

    interface Props {
        grid: string[][];
        interactive?: boolean;
        disabled?: boolean;
        selectedPath?: BoardCell[];
        onpathchange?: (path: BoardCell[]) => void;
    }

    let { grid, interactive = false, disabled = false, selectedPath = [], onpathchange }: Props = $props();

    const size = $derived(grid.length);

    let boardEl: HTMLDivElement | undefined = $state();
    let dragPointerId: number | null = null;
    let dragStart: BoardCell | null = null;
    let dragMoved = false;
    let dragPath: BoardCell[] = [];
    /** Suppress the synthetic click after a touch/pen gesture. */
    let suppressClick = false;

    function handleCellClick(r: number, c: number) {
        if (!interactive || disabled || !onpathchange) return;
        if (suppressClick) {
            suppressClick = false;
            return;
        }
        onpathchange(applyCellTap(selectedPath, r, c, size));
    }

    function cellFromPoint(clientX: number, clientY: number): BoardCell | null {
        const el = document.elementFromPoint(clientX, clientY);
        const cellBtn = el?.closest?.('[data-cell-r]') as HTMLElement | null;
        if (!cellBtn || !boardEl?.contains(cellBtn)) return null;
        const r = Number(cellBtn.dataset.cellR);
        const c = Number(cellBtn.dataset.cellC);
        if (!Number.isInteger(r) || !Number.isInteger(c)) return null;
        return { r, c };
    }

    function handlePointerDown(e: PointerEvent, r: number, c: number) {
        if (!interactive || disabled || !onpathchange) return;
        // Mouse uses click for tap semantics; only capture touch/pen for swipe paths.
        if (e.pointerType === 'mouse') return;
        e.preventDefault();
        dragPointerId = e.pointerId;
        dragStart = { r, c };
        dragMoved = false;
        dragPath = [];
        (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
    }

    function handlePointerMove(e: PointerEvent) {
        if (dragPointerId === null || e.pointerId !== dragPointerId || !onpathchange || !dragStart) return;
        const cell = cellFromPoint(e.clientX, e.clientY);
        if (!cell) return;
        if (cell.r === dragStart.r && cell.c === dragStart.c && !dragMoved) return;

        if (!dragMoved) {
            dragMoved = true;
            dragPath = applyCellDragEnter([], dragStart.r, dragStart.c, size);
        }

        const next = applyCellDragEnter(dragPath, cell.r, cell.c, size);
        const changed =
            next.length !== dragPath.length ||
            next.some((p, i) => p.r !== dragPath[i]?.r || p.c !== dragPath[i]?.c);
        if (changed) {
            dragPath = next;
            onpathchange(dragPath);
        }
    }

    function endPointerGesture(e: PointerEvent) {
        if (dragPointerId === null || e.pointerId !== dragPointerId) return;
        const start = dragStart;
        const wasMoved = dragMoved;
        dragPointerId = null;
        dragStart = null;
        dragMoved = false;
        dragPath = [];
        suppressClick = true;

        if (!wasMoved && start && onpathchange) {
            onpathchange(applyCellTap(selectedPath, start.r, start.c, size));
        }
    }
</script>

<div class="board" data-testid="boggle-board" style:--board-size={size} bind:this={boardEl}>
    {#each grid as row, r}
        {#each row as cell, c}
            {@const pathIdx = pathIndex(selectedPath, r, c)}
            {@const isSelected = pathIdx >= 0}
            {#if interactive}
                <button
                    type="button"
                    class="cell interactive"
                    class:selected={isSelected}
                    class:last-selected={isSelected && pathIdx === selectedPath.length - 1}
                    {disabled}
                    aria-label="{cell}{isSelected ? `, letter ${pathIdx + 1} in word` : ''}"
                    data-testid="boggle-cell-{r}-{c}"
                    data-cell-r={r}
                    data-cell-c={c}
                    onclick={() => handleCellClick(r, c)}
                    onpointerdown={e => handlePointerDown(e, r, c)}
                    onpointermove={handlePointerMove}
                    onpointerup={endPointerGesture}
                    onpointercancel={endPointerGesture}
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
        flex-shrink: 0;
        width: var(--board-max, 100%);
        max-width: min(
            var(--board-max, 100%),
            calc(100svw - 1rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px))
        );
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

    .cell.selected {
        background: linear-gradient(145deg, #3f3f46, #27272a);
        border-color: var(--game-accent-primary, #a78bfa);
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.12),
            0 0 0 1px color-mix(in srgb, var(--game-accent-primary, #a78bfa) 35%, transparent);
    }

    .cell.last-selected {
        background: linear-gradient(145deg, #52525b, #3f3f46);
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.16),
            0 0 0 2px var(--game-accent-primary, #a78bfa);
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
            font-size: clamp(1rem, 48cqi, 4.5rem);
        }
    }
</style>
