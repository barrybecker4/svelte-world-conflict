<script lang="ts">
    import type { CellState } from '#lib/game/types.js';
    import type { CollapseMarkMotion } from '#lib/game/collapseAnimDiff.js';
    import { collapseMotionKey } from '#lib/game/collapseAnimDiff.js';
    import { COLLAPSE_MARK_MOTION_MS } from '#lib/game/collapseAnimTiming.js';
    import QuantumMarkGraphic from '#lib/components/QuantumMarkGraphic.svelte';
    import { cellDimmed, cellLinkTooltip, classicalBlocked } from '#lib/components/boardLinkGeometry.js';

    interface Props {
        cells: CellState[];
        links: [number, [number, number]][];
        canPickSpooky: boolean;
        selectedCell: number | null;
        highlightedMoveIds: number[];
        highlightedSet: Set<number>;
        loopClosingSecondCells: number[];
        /** Legal second endpoints for the selected first square (subset may be loop closers). */
        legalSecondCells: number[];
        reduceMotion: boolean;
        /** During loop-collapse animation: spooky mark motion per cell/moveId. */
        collapseMarkMotion?: Map<string, CollapseMarkMotion> | null;
        /** After collapse animation, skip classical pop-in briefly to avoid double motion. */
        suppressClassicalPopIn?: boolean;
        onCellClick: (i: number) => void;
        onHighlightEnter: (moveIds: number[]) => void;
        onHighlightLeave: () => void;
    }

    let {
        cells,
        links,
        canPickSpooky,
        selectedCell,
        highlightedMoveIds,
        highlightedSet,
        loopClosingSecondCells,
        legalSecondCells,
        reduceMotion,
        collapseMarkMotion = null,
        suppressClassicalPopIn = false,
        onCellClick,
        onHighlightEnter,
        onHighlightLeave
    }: Props = $props();

    const highlightActive = $derived(highlightedMoveIds.length > 0);
    const collapseMotionActive = $derived(collapseMarkMotion !== null && collapseMarkMotion.size > 0);

    function spookyMarkLabel(player: string, moveId: number, motion: CollapseMarkMotion | null): string {
        return `${player} move ${moveId}, ${motion === 'resolve' ? 'collapsed' : 'entangled'}`;
    }

    function cellMarkCount(cell: CellState): number {
        return (cell.classical ? 1 : 0) + cell.spooky.length;
    }
</script>

<div class="board" style:--collapse-mark-dur={collapseMotionActive ? `${COLLAPSE_MARK_MOTION_MS}ms` : undefined}>
    {#each cells as cell, i}
        <button
            type="button"
            class="cell"
            class:no-anim={reduceMotion}
            class:selected={selectedCell === i}
            class:playable={canPickSpooky && !classicalBlocked(cell)}
            class:dim-cell={cellDimmed(i, cell, {
                highlightActive,
                highlightedSet,
                selectedCell,
                loopClosingSecondCells,
                legalSecondCells
            })}
            class:link-endpoint={highlightActive && cell.spooky.some(s => highlightedSet.has(s.moveId))}
            class:loop-closer={canPickSpooky && selectedCell !== null && loopClosingSecondCells.includes(i)}
            class:legal-second={canPickSpooky &&
                selectedCell !== null &&
                legalSecondCells.includes(i) &&
                !loopClosingSecondCells.includes(i)}
            class:cell-classical-x={cell.classical?.player === 'X'}
            class:cell-classical-o={cell.classical?.player === 'O'}
            class:marks-grid={cellMarkCount(cell) > 2}
            disabled={!canPickSpooky || classicalBlocked(cell)}
            title={cellLinkTooltip(cell, i, links)}
            onclick={() => onCellClick(i)}
            onmouseenter={() => onHighlightEnter(cell.spooky.map(s => s.moveId))}
            onmouseleave={onHighlightLeave}
            onfocus={() => onHighlightEnter(cell.spooky.map(s => s.moveId))}
            onblur={onHighlightLeave}
            onpointerdown={() => {
                if (cell.spooky.length > 0) onHighlightEnter(cell.spooky.map(s => s.moveId));
            }}
        >
            {#if cell.classical}
                <span class="sr-only">{cell.classical.player} move {cell.classical.moveId}, collapsed</span>
                <QuantumMarkGraphic
                    player={cell.classical.player}
                    moveId={cell.classical.moveId}
                    variant="classical"
                    animateEntrance={!reduceMotion && !suppressClassicalPopIn}
                />
            {/if}
            {#each cell.spooky as s}
                {@const motion = collapseMarkMotion?.get(collapseMotionKey(i, s.moveId)) ?? null}
                {#if motion !== 'recede'}
                    <span class="sr-only">{spookyMarkLabel(s.player, s.moveId, motion)}</span>
                {/if}
                <QuantumMarkGraphic
                    player={s.player}
                    moveId={s.moveId}
                    variant="spooky"
                    collapseMotion={motion}
                    {reduceMotion}
                />
            {/each}
            {#if !cell.classical && cell.spooky.length === 0}
                <span class="empty">&nbsp;</span>
            {/if}
        </button>
    {/each}
</div>

<style>
    .board {
        position: relative;
        z-index: 2;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        grid-template-rows: repeat(3, auto);
        align-content: start;
        --board-gap: clamp(3px, 1%, 8px);
        gap: var(--board-gap);
        width: 100%;
        min-height: 0;
    }
    .cell {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1px;
        width: 100%;
        min-width: 0;
        min-height: 0;
        aspect-ratio: 1;
        height: auto;
        overflow: hidden;
        box-sizing: border-box;
        font-weight: 700;
        border: 2px solid #475569;
        background: rgba(30, 41, 59, 0.58);
        color: #f1f5f9;
        border-radius: 6px;
        cursor: default;
        padding: 5px 4px 6px;
        font-size: 0.75rem;
        line-height: 1.1;
        transition:
            background 0.2s ease,
            box-shadow 0.2s ease,
            border-color 0.2s ease;
    }
    .cell.cell-classical-x {
        border-color: #f87171;
        background: color-mix(in srgb, #dc2626 18%, rgba(30, 41, 59, 0.58));
    }
    .cell.cell-classical-o {
        border-color: #60a5fa;
        background: color-mix(in srgb, #2563eb 18%, rgba(30, 41, 59, 0.58));
    }
    .cell.no-anim {
        transition: none;
    }
    .cell.marks-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        grid-auto-flow: row;
        align-content: center;
        justify-items: center;
        gap: 1px 2px;
    }
    .cell.marks-grid :global(.mark-root) {
        width: 100%;
        max-height: none;
    }
    .cell.marks-grid :global(.mark-root .mark-svg) {
        max-width: min(3.25rem, 92%);
    }
    .cell.marks-grid :global(.mark-root.spooky .mark-svg) {
        max-width: min(2.75rem, 88%);
    }
    .cell.playable {
        cursor: pointer;
    }
    .cell.playable:hover {
        background: rgba(51, 65, 85, 0.72);
    }
    .cell.selected {
        border-color: #22c55e;
        box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.35);
    }
    .cell.dim-cell {
        opacity: 0.55;
    }
    .cell.link-endpoint:not(.dim-cell) {
        box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.12);
        z-index: 1;
    }
    .cell.loop-closer {
        border-color: #4ade80;
        box-shadow: 0 0 0 2px rgba(74, 222, 128, 0.45);
        z-index: 2;
        opacity: 1;
    }
    .cell.loop-closer:not(.no-anim) {
        animation: loop-ring 1.1s ease-in-out infinite;
    }
    .cell.legal-second {
        border-color: #64748b;
        box-shadow: inset 0 0 0 1px rgba(148, 163, 184, 0.55);
        z-index: 1;
        opacity: 1;
    }
    @keyframes loop-ring {
        0%,
        100% {
            box-shadow: 0 0 0 2px rgba(74, 222, 128, 0.35);
        }
        50% {
            box-shadow: 0 0 0 5px rgba(74, 222, 128, 0.55);
        }
    }
    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
    }
</style>
