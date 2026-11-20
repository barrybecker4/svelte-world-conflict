<script lang="ts">
    import type { CellState, QuantumTTTState } from '#lib/game/types.js';
    import { PLAYER_COLORS } from '#lib/game/constants.js';
    import { linkPath } from '#lib/components/boardLinkGeometry.js';

    interface Props {
        quantumState: QuantumTTTState;
        links: [number, [number, number]][];
        highlightedSet: Set<number>;
        highlightedMoveIdsLength: number;
        collapseLoopMoveIdSet: Set<number> | null;
        reduceMotion: boolean;
        canPickSpooky: boolean;
        selectedCell: number | null;
        loopClosingSecondCells: number[];
        /** Legal second endpoints for `selectedCell` (loop closers are drawn on top in green). */
        legalSecondCells: number[];
        /** True while the board is frozen on pre-collapse cells after `playing` has begun. */
        collapseLoopHighlight?: boolean;
        /** Cells used to resolve link player colors; defaults to `quantumState.cells`. */
        cellsForLinks?: CellState[] | null;
    }

    let {
        quantumState,
        links,
        highlightedSet,
        highlightedMoveIdsLength,
        collapseLoopMoveIdSet,
        reduceMotion,
        canPickSpooky,
        selectedCell,
        loopClosingSecondCells,
        legalSecondCells,
        collapseLoopHighlight = false,
        cellsForLinks = null
    }: Props = $props();

    const markColor = (player: 'X' | 'O') => (player === 'X' ? PLAYER_COLORS[0] : PLAYER_COLORS[1]);

    const cellsForPlayerLookup = $derived(cellsForLinks ?? quantumState.cells);
    const isSettled = $derived((cell: number) => cellsForPlayerLookup[cell]?.classical != null);
    const showLoopCollapseStyle = $derived(
        (quantumState.phase === 'collapse_choice' || collapseLoopHighlight) && collapseLoopMoveIdSet !== null
    );
</script>

<svg class="links-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    {#if canPickSpooky && selectedCell !== null && legalSecondCells.length > 0}
        {#each legalSecondCells.filter(t => !loopClosingSecondCells.includes(t)) as target (target)}
            <path
                d={linkPath(selectedCell, target, isSettled)}
                class="link-preview-plain"
                class:no-anim={reduceMotion}
                fill="none"
                stroke="#94a3b8"
                stroke-width="1.1"
                stroke-dasharray="4 3"
                stroke-linecap="round"
                stroke-opacity="0.85"
            />
        {/each}
        {#each loopClosingSecondCells as target (target)}
            <path
                d={linkPath(selectedCell, target, isSettled)}
                class="loop-preview"
                class:no-anim={reduceMotion}
                fill="none"
                stroke="#4ade80"
                stroke-width="1.35"
                stroke-dasharray="3.5 2.5"
                stroke-linecap="round"
                stroke-opacity="0.9"
            />
        {/each}
    {/if}
    {#each links.filter(([, [a, b]]) => a !== b) as [moveId, [a, b]] (moveId)}
        {@const player =
            cellsForPlayerLookup[a].spooky.find(s => s.moveId === moveId)?.player ??
            cellsForPlayerLookup[b].spooky.find(s => s.moveId === moveId)?.player ??
            'X'}
        {@const stroke = markColor(player)}
        {@const hi = highlightedSet.has(moveId)}
        {@const dim = highlightedMoveIdsLength > 0 && !hi}
        {@const loopEm = !!(showLoopCollapseStyle && collapseLoopMoveIdSet?.has(moveId))}
        {@const collapseBranchDim = !!(
            showLoopCollapseStyle &&
            collapseLoopMoveIdSet &&
            !collapseLoopMoveIdSet.has(moveId) &&
            !hi
        )}
        {#if loopEm && !hi}
            <path
                d={linkPath(a, b, isSettled)}
                fill="none"
                stroke="rgba(251, 191, 36, 0.45)"
                stroke-width={reduceMotion ? 3.4 : 4.4}
                stroke-linecap="round"
                stroke-linejoin="round"
                class="link-loop-aura"
                class:no-anim={reduceMotion}
            />
        {/if}
        {#if hi}
            <path
                d={linkPath(a, b, isSettled)}
                fill="none"
                stroke="rgba(255,255,255,0.45)"
                stroke-width="3.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="link-glow"
                class:no-anim={reduceMotion}
            />
        {/if}
        <path
            d={linkPath(a, b, isSettled)}
            fill="none"
            {stroke}
            stroke-width={hi ? 2.85 : loopEm ? 2.95 : collapseBranchDim ? 0.55 : dim ? 0.55 : 1.35}
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-opacity={hi ? 1 : loopEm ? 1 : collapseBranchDim ? 0.12 : dim ? 0.07 : 0.9}
            class="link-path"
            class:link-loop-core={loopEm && !hi && !reduceMotion}
            class:no-anim={reduceMotion}
        />
    {/each}
</svg>

<style>
    .links-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 1;
    }
    .loop-preview {
        pointer-events: none;
    }
    .link-preview-plain {
        pointer-events: none;
    }
    .link-glow {
        pointer-events: none;
    }
    .link-loop-aura {
        pointer-events: none;
    }
    .link-loop-core {
        filter: drop-shadow(0 0 2px rgba(251, 191, 36, 0.85));
    }
    .link-path {
        transition:
            stroke-opacity 0.2s ease,
            stroke-width 0.2s ease;
    }
    .link-path.no-anim {
        transition: none;
    }
</style>
