<script lang="ts">
    import type { Snippet } from 'svelte';
    import { activeMoveEndpoints, listLoopClosingSecondCells, collapseCycleMoveIds } from '$lib/game/logic';
    import type { QuantumTTTState } from '$lib/game/types';
    import { classicalBlocked } from '$lib/components/boardLinkGeometry';
    import QuantumBoardStatus from '$lib/components/quantum-board/QuantumBoardStatus.svelte';
    import BoardHelpRail from '$lib/components/quantum-board/BoardHelpRail.svelte';
    import CollapseChoicePanel from '$lib/components/quantum-board/CollapseChoicePanel.svelte';
    import QuantumLinksSvg from '$lib/components/quantum-board/QuantumLinksSvg.svelte';
    import QuantumBoardGrid from '$lib/components/quantum-board/QuantumBoardGrid.svelte';

    interface PlayerInfo {
        slotIndex: number;
        name: string;
    }

    interface Props {
        quantumState: QuantumTTTState;
        mySlotIndex: number;
        players?: PlayerInfo[];
        disabled?: boolean;
        onSpooky: (a: number, b: number) => void;
        onCollapse: (optionIndex: 0 | 1) => void;
        footer?: Snippet;
    }

    let {
        quantumState,
        mySlotIndex,
        players,
        disabled = false,
        onSpooky,
        onCollapse,
        footer
    }: Props = $props();

    let selectedCell = $state<number | null>(null);
    let highlightedMoveIds = $state<number[]>([]);

    const reduceMotion =
        typeof window !== 'undefined' &&
        typeof matchMedia !== 'undefined' &&
        matchMedia('(prefers-reduced-motion: reduce)').matches;

    const links = $derived.by(() => {
        try {
            return [...activeMoveEndpoints(quantumState.cells).entries()];
        } catch {
            return [] as [number, [number, number]][];
        }
    });

    const highlightedSet = $derived(new Set(highlightedMoveIds));

    const collapseLoopMoveIdSet = $derived.by((): Set<number> | null => {
        const ids = collapseCycleMoveIds(quantumState);
        return ids ? new Set(ids) : null;
    });

    const canPickSpooky = $derived(
        !disabled &&
            quantumState.phase === 'playing' &&
            quantumState.winner === null &&
            quantumState.currentPlayer === mySlotIndex
    );

    const loopClosingSecondCells = $derived.by((): number[] => {
        if (!canPickSpooky || selectedCell === null) return [];
        try {
            return listLoopClosingSecondCells(
                quantumState.cells,
                quantumState.nextMoveId,
                selectedCell
            );
        } catch {
            return [];
        }
    });

    const isChooser = $derived(
        quantumState.phase === 'collapse_choice' && quantumState.chooserSlot === mySlotIndex
    );

    function handleCellClick(i: number) {
        if (!canPickSpooky) return;
        if (classicalBlocked(quantumState.cells[i])) return;

        if (selectedCell === null) {
            selectedCell = i;
            return;
        }
        if (selectedCell === i) {
            selectedCell = null;
            return;
        }
        if (classicalBlocked(quantumState.cells[selectedCell])) {
            selectedCell = i;
            return;
        }
        onSpooky(selectedCell, i);
        selectedCell = null;
    }

    const showBoardHelp = $derived(
        quantumState.phase === 'playing' && quantumState.winner === null
    );
    const showCollapsePick = $derived(
        quantumState.phase === 'collapse_choice' && quantumState.collapseOptions && isChooser
    );
    const showRail = $derived(showBoardHelp || showCollapsePick);
    const layoutSolo = $derived(!showRail);
</script>

<div class="wrap">
    <div
        class="layout-main"
        class:layout-main--solo={layoutSolo}
        class:layout-main--has-footer={footer !== undefined}
    >
        <QuantumBoardStatus
            {quantumState}
            {mySlotIndex}
            {players}
            {canPickSpooky}
            {isChooser}
        />

        {#if showRail}
            <aside class="g-rail" aria-label="Rules and loop resolution">
                {#if showBoardHelp}
                    <BoardHelpRail
                        {canPickSpooky}
                        {selectedCell}
                        {loopClosingSecondCells}
                        inRail={true}
                    />
                {/if}
                {#if showCollapsePick && quantumState.collapseOptions}
                    <div class="rail-collapse-wrap">
                        <CollapseChoicePanel options={quantumState.collapseOptions} {onCollapse} />
                    </div>
                {/if}
            </aside>
        {/if}

        <div class="g-board">
            <div class="board-shell">
                <QuantumLinksSvg
                    {quantumState}
                    {links}
                    {highlightedSet}
                    highlightedMoveIdsLength={highlightedMoveIds.length}
                    {collapseLoopMoveIdSet}
                    {reduceMotion}
                    {canPickSpooky}
                    {selectedCell}
                    {loopClosingSecondCells}
                />
                <QuantumBoardGrid
                    cells={quantumState.cells}
                    {links}
                    {canPickSpooky}
                    {selectedCell}
                    highlightedMoveIds={highlightedMoveIds}
                    {highlightedSet}
                    {loopClosingSecondCells}
                    {reduceMotion}
                    onCellClick={handleCellClick}
                    onHighlightEnter={(ids) => {
                        highlightedMoveIds = ids;
                    }}
                    onHighlightLeave={() => {
                        highlightedMoveIds = [];
                    }}
                />
            </div>

            {#if canPickSpooky && selectedCell !== null}
                <p class="hint">
                    Selected square {selectedCell + 1}. Tap another empty square to link, or tap again to cancel.
                </p>
            {/if}
        </div>

        {#if footer}
            <div class="g-left-footer">
                {@render footer()}
            </div>
        {/if}
    </div>
</div>

<style>
    .wrap {
        --board-size: min(600px, 92vw, 60vh);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        width: 100%;
        max-width: min(640px, 100%);
    }
    @media (min-width: 992px) {
        .wrap {
            max-width: min(1280px, 100%);
        }
    }
    .layout-main {
        display: grid;
        gap: 1rem;
        width: 100%;
        justify-items: center;
        grid-template-columns: 1fr;
    }
    .layout-main--solo:not(.layout-main--has-footer) {
        grid-template-areas:
            'status'
            'board';
    }
    .layout-main--solo.layout-main--has-footer {
        grid-template-areas:
            'status'
            'board'
            'footer';
    }
    .layout-main:not(.layout-main--solo):not(.layout-main--has-footer) {
        grid-template-areas:
            'status'
            'rail'
            'board';
    }
    .layout-main:not(.layout-main--solo).layout-main--has-footer {
        grid-template-areas:
            'status'
            'rail'
            'board'
            'footer';
    }
    .g-board {
        grid-area: board;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        width: 100%;
        max-width: var(--board-size);
    }
    .g-left-footer {
        grid-area: footer;
        width: 100%;
        max-width: var(--board-size);
        display: flex;
        flex-direction: column;
        align-items: center;
    }
    .g-rail {
        grid-area: rail;
        box-sizing: border-box;
        width: min(100%, var(--board-size));
        display: flex;
        flex-direction: column;
        gap: 1rem;
        align-self: stretch;
        padding: 0.75rem 0.9rem;
        border-radius: 8px;
        background: #0f172a;
        border: 1px solid #334155;
    }
    @media (min-width: 992px) {
        .layout-main:not(.layout-main--solo).layout-main--has-footer {
            grid-template-columns: var(--board-size) minmax(240px, 420px);
            grid-template-rows: auto 1fr auto;
            grid-template-areas:
                'status rail'
                'board rail'
                'footer rail';
            width: fit-content;
            max-width: 100%;
            justify-items: stretch;
            align-items: stretch;
            column-gap: 1.25rem;
            row-gap: 1rem;
        }
        .layout-main:not(.layout-main--solo):not(.layout-main--has-footer) {
            grid-template-columns: var(--board-size) minmax(240px, 420px);
            grid-template-rows: auto 1fr;
            grid-template-areas:
                'status rail'
                'board rail';
            width: fit-content;
            max-width: 100%;
            justify-items: stretch;
            align-items: stretch;
            column-gap: 1.25rem;
            row-gap: 1rem;
        }
        .layout-main:not(.layout-main--solo) .g-rail {
            width: 100%;
            height: 100%;
            min-height: 0;
        }
        .layout-main:not(.layout-main--solo) .rail-collapse-wrap :global(.collapse-options) {
            grid-template-columns: 1fr;
        }
    }
    .board-shell {
        position: relative;
        width: 100%;
        max-width: var(--board-size);
    }
    .hint {
        margin: 0;
        font-size: 0.9rem;
        color: #94a3b8;
        text-align: center;
    }
</style>
