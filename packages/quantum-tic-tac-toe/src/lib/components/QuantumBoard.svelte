<script lang="ts">
    import type { Snippet } from 'svelte';
    import { onDestroy } from 'svelte';
    import { Spinner } from 'shared-ui';
    import { activeMoveEndpoints, listLoopClosingSecondCells, collapseCycleMoveIds, listLegalSpookyMoves } from '$lib/game/logic';
    import { slotToMark } from '$lib/game/logic/cellState';
    import type { CellState, QuantumTTTState } from '$lib/game/types';
    import { computeCollapseMarkMotion, type CollapseMarkMotion } from '$lib/game/collapseAnimDiff';
    import { COLLAPSE_ANIM_HOLD_MS, COLLAPSE_POPIN_SUPPRESS_MS } from '$lib/game/collapseAnimTiming';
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
        /** True while very-hard AI search runs; shows a strip under the board. */
        aiVeryHardThinking?: boolean;
        onSpooky: (a: number, b: number) => void;
        onCollapse: (optionIndex: 0 | 1) => void;
        footer?: Snippet;
    }

    let {
        quantumState,
        mySlotIndex,
        players,
        disabled = false,
        aiVeryHardThinking = false,
        onSpooky,
        onCollapse,
        footer
    }: Props = $props();

    let selectedCell = $state<number | null>(null);
    let highlightedMoveIds = $state<number[]>([]);

    type CollapseAnimPack = {
        before: CellState[];
        motion: Map<string, CollapseMarkMotion>;
        loopIds: number[];
    };

    let collapseAnim = $state<CollapseAnimPack | null>(null);
    let suppressClassicalPopIn = $state(false);
    let prevQuantum = $state.raw<QuantumTTTState | undefined>(undefined);
    /**
     * True while this client is the loop resolver in collapse_choice, until the settle timer
     * fires. Keeps the rail visible across frames and across unrelated `quantumState` updates
     * (poll/WebSocket) that would otherwise run effect cleanup and kill the animation mid-way.
     */
    let chooserRailLatch = $state(false);

    let collapseHoldTimerId: number | undefined;
    let collapsePopinTimerId: number | undefined;

    const reduceMotion =
        typeof window !== 'undefined' &&
        typeof matchMedia !== 'undefined' &&
        matchMedia('(prefers-reduced-motion: reduce)').matches;

    $effect.pre(() => {
        const q = quantumState;

        if (q.phase === 'collapse_choice' && q.chooserSlot === mySlotIndex) {
            chooserRailLatch = true;
        }

        const p = prevQuantum;
        prevQuantum = q;

        if (p && p.phase === 'collapse_choice' && q.phase !== 'collapse_choice') {
            if (collapseHoldTimerId !== undefined) {
                window.clearTimeout(collapseHoldTimerId);
                collapseHoldTimerId = undefined;
            }

            const motion = computeCollapseMarkMotion(p.cells, q.cells);
            const isResolver = p.chooserSlot === mySlotIndex;

            if (motion.size > 0 && !reduceMotion) {
                const loopIds = p.collapsePendingCycleMoveIds ?? [];
                collapseAnim = {
                    before: p.cells.map((c) => ({
                        classical: c.classical,
                        spooky: [...c.spooky]
                    })),
                    motion,
                    loopIds: [...loopIds]
                };
                const clearLatchForResolver = isResolver;
                collapseHoldTimerId = window.setTimeout(() => {
                    collapseHoldTimerId = undefined;
                    collapseAnim = null;
                    if (clearLatchForResolver) {
                        chooserRailLatch = false;
                    }
                    suppressClassicalPopIn = true;
                    if (collapsePopinTimerId !== undefined) {
                        window.clearTimeout(collapsePopinTimerId);
                    }
                    collapsePopinTimerId = window.setTimeout(() => {
                        collapsePopinTimerId = undefined;
                        suppressClassicalPopIn = false;
                    }, COLLAPSE_POPIN_SUPPRESS_MS);
                }, COLLAPSE_ANIM_HOLD_MS);
            } else if (isResolver) {
                chooserRailLatch = false;
            }
        }
    });

    onDestroy(() => {
        if (collapseHoldTimerId !== undefined) {
            window.clearTimeout(collapseHoldTimerId);
            collapseHoldTimerId = undefined;
        }
        if (collapsePopinTimerId !== undefined) {
            window.clearTimeout(collapsePopinTimerId);
            collapsePopinTimerId = undefined;
        }
        collapseAnim = null;
        chooserRailLatch = false;
        suppressClassicalPopIn = false;
    });

    const displayCells = $derived(collapseAnim?.before ?? quantumState.cells);

    const links = $derived.by(() => {
        try {
            return [...activeMoveEndpoints(displayCells).entries()];
        } catch {
            return [] as [number, [number, number]][];
        }
    });

    const highlightedSet = $derived(new Set(highlightedMoveIds));

    const collapseLoopMoveIdSet = $derived.by((): Set<number> | null => {
        if (collapseAnim !== null) {
            return new Set(collapseAnim.loopIds);
        }
        const ids = collapseCycleMoveIds(quantumState);
        return ids ? new Set(ids) : null;
    });

    const collapseLoopHighlight = $derived(collapseAnim !== null);

    const canPickSpooky = $derived(
        !disabled &&
            collapseAnim === null &&
            quantumState.phase === 'playing' &&
            quantumState.winner === null &&
            quantumState.currentPlayer === mySlotIndex
    );

    const classicalOpenCellCount = $derived(quantumState.cells.filter(c => c.classical === null).length);
    const legalSpookyPairCount = $derived(listLegalSpookyMoves(quantumState).length);

    /** Legal second endpoints for the current first pick (same basis as `handleCellClick`). */
    const spookyPickHighlight = $derived.by((): { legalSecondCells: number[]; loopClosingSecondCells: number[] } => {
        if (!canPickSpooky || selectedCell === null) {
            return { legalSecondCells: [], loopClosingSecondCells: [] };
        }
        try {
            const sel = selectedCell;
            const legalPartners = new Set<number>();
            for (const [a, b] of listLegalSpookyMoves(quantumState)) {
                if (a === sel) legalPartners.add(b);
                else if (b === sel) legalPartners.add(a);
            }
            const candidates = listLoopClosingSecondCells(
                quantumState.cells,
                quantumState.nextMoveId,
                sel
            );
            const loopClosingSecondCells = candidates.filter(j => legalPartners.has(j));
            const legalSecondCells = [...legalPartners].sort((x, y) => x - y);
            return { legalSecondCells, loopClosingSecondCells };
        } catch {
            return { legalSecondCells: [], loopClosingSecondCells: [] };
        }
    });

    const legalSecondCells = $derived(spookyPickHighlight.legalSecondCells);
    const loopClosingSecondCells = $derived(spookyPickHighlight.loopClosingSecondCells);
    const legalSecondFromFirstCount = $derived(legalSecondCells.length);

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
        const first = selectedCell;
        const ok = listLegalSpookyMoves(quantumState).some(
            ([a, b]) => (a === first && b === i) || (a === i && b === first)
        );
        if (!ok) {
            selectedCell = i;
            return;
        }
        onSpooky(first, i);
        selectedCell = null;
    }

    const showBoardHelp = $derived(
        quantumState.phase === 'playing' && quantumState.winner === null
    );
    const showCollapsePick = $derived(
        quantumState.phase === 'collapse_choice' && quantumState.collapseOptions && isChooser
    );
    /** Observers lose `showBoardHelp` while phase is collapse_choice — still reserve the rail so the board grid width never jumps to solo mid-game. */
    const collapseRailPlaceholder = $derived(
        quantumState.phase === 'collapse_choice' &&
            quantumState.winner === null &&
            !showCollapsePick
    );

    /** Once help, collapse UI, or settle motion used the rail, keep a spacer when the game ends so the board grid does not jump to solo width. */
    let hadSubstantiveRail = $state(false);
    $effect(() => {
        if (
            showBoardHelp ||
            showCollapsePick ||
            collapseRailPlaceholder ||
            chooserRailLatch ||
            collapseAnim !== null
        ) {
            hadSubstantiveRail = true;
        }
    });

    const showRail = $derived(
        showBoardHelp ||
            showCollapsePick ||
            collapseRailPlaceholder ||
            chooserRailLatch ||
            collapseAnim !== null ||
            (disabled && hadSubstantiveRail)
    );
    const layoutSolo = $derived(!showRail);
</script>

<div class="wrap" data-testid="quantum-board">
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
                {#if showCollapsePick && quantumState.collapseOptions}
                    <div class="rail-collapse-wrap">
                        <CollapseChoicePanel
                            options={quantumState.collapseOptions}
                            decidingMark={slotToMark(quantumState.chooserSlot!)}
                            {onCollapse}
                        />
                    </div>
                {:else if collapseAnim !== null || (chooserRailLatch && !showCollapsePick)}
                    <div class="rail-collapse-settling" role="status" aria-live="polite" aria-busy="true">
                        <p class="rail-settling-title">The loop is settling…</p>
                        <p class="rail-settling-hint">Watch the marks on the board lock in or fade away.</p>
                    </div>
                {:else if showBoardHelp}
                    <BoardHelpRail
                        {canPickSpooky}
                        {selectedCell}
                        {loopClosingSecondCells}
                        {legalSecondFromFirstCount}
                        {classicalOpenCellCount}
                        {legalSpookyPairCount}
                        inRail={true}
                    />
                {:else if collapseRailPlaceholder}
                    <div class="rail-await-resolve">
                        <p class="rail-await-title">Waiting for loop resolution…</p>
                        <p class="rail-await-hint">
                            The other player is choosing how this loop settles. The board animates once they pick an
                            outcome.
                        </p>
                    </div>
                {:else if disabled && hadSubstantiveRail}
                    <div class="rail-completed-placeholder" aria-hidden="true"></div>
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
                    {collapseLoopHighlight}
                    cellsForLinks={displayCells}
                    {reduceMotion}
                    {canPickSpooky}
                    {selectedCell}
                    {loopClosingSecondCells}
                    legalSecondCells={legalSecondCells}
                />
                <QuantumBoardGrid
                    cells={displayCells}
                    {links}
                    {canPickSpooky}
                    {selectedCell}
                    highlightedMoveIds={highlightedMoveIds}
                    {highlightedSet}
                    {loopClosingSecondCells}
                    legalSecondCells={legalSecondCells}
                    {reduceMotion}
                    collapseMarkMotion={collapseAnim?.motion ?? null}
                    {suppressClassicalPopIn}
                    onCellClick={handleCellClick}
                    onHighlightEnter={(ids) => {
                        highlightedMoveIds = ids;
                    }}
                    onHighlightLeave={() => {
                        highlightedMoveIds = [];
                    }}
                />
            </div>

            {#if aiVeryHardThinking}
                <div class="ai-thinking-strip" role="status" aria-live="polite" aria-busy="true">
                    <div class="ai-thinking-strip-main">
                        <Spinner size="sm" color="blue" />
                        <span class="ai-thinking-strip-label">Very hard AI is thinking…</span>
                    </div>
                    <div class="ai-thinking-strip-bar" aria-hidden="true">
                        <div class="ai-thinking-strip-bar-fill"></div>
                    </div>
                </div>
            {/if}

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
        .layout-main:not(.layout-main--solo) .g-board {
            align-self: start;
        }
        .layout-main:not(.layout-main--solo) .rail-collapse-wrap :global(.collapse-options) {
            grid-template-columns: 1fr;
        }
    }
    .rail-collapse-settling {
        box-sizing: border-box;
        width: 100%;
        min-height: clamp(220px, 42vh, 480px);
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 0.5rem;
        padding: 0.35rem 0.15rem;
    }
    .rail-settling-title {
        margin: 0;
        font-size: 1rem;
        font-weight: 700;
        color: #e2e8f0;
    }
    .rail-await-resolve {
        box-sizing: border-box;
        width: 100%;
        min-height: clamp(220px, 42vh, 480px);
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 0.5rem;
        padding: 0.35rem 0.15rem;
    }
    .rail-await-title {
        margin: 0;
        font-size: 1rem;
        font-weight: 700;
        color: #e2e8f0;
    }
    .rail-await-hint {
        margin: 0;
        font-size: 0.88rem;
        line-height: 1.35;
        color: #94a3b8;
    }
    .rail-completed-placeholder {
        box-sizing: border-box;
        width: 100%;
        min-height: clamp(220px, 42vh, 480px);
        flex: 1 1 auto;
        min-width: 0;
    }
    .board-shell {
        position: relative;
        width: 100%;
        max-width: var(--board-size);
    }
    .ai-thinking-strip {
        width: 100%;
        max-width: var(--board-size);
        box-sizing: border-box;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.4rem 0.65rem;
        padding: 0.4rem 0.55rem;
        border-radius: 6px;
        background: rgba(30, 41, 59, 0.55);
        border: 1px solid rgba(51, 65, 85, 0.85);
    }
    .ai-thinking-strip-main {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        flex: 0 0 auto;
    }
    .ai-thinking-strip :global(.loading-container) {
        gap: 0;
    }
    .ai-thinking-strip :global(.loading-text) {
        display: none;
    }
    .ai-thinking-strip-label {
        font-size: 0.82rem;
        font-weight: 600;
        color: #cbd5e1;
        white-space: nowrap;
    }
    .ai-thinking-strip-bar {
        flex: 1 1 72px;
        min-width: 72px;
        height: 4px;
        border-radius: 999px;
        background: #334155;
        overflow: hidden;
    }
    .ai-thinking-strip-bar-fill {
        width: 36%;
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, #2563eb, #93c5fd);
        animation: ai-thinking-strip-bar 1.15s ease-in-out infinite;
    }
    @keyframes ai-thinking-strip-bar {
        0% {
            transform: translateX(-120%);
        }
        100% {
            transform: translateX(320%);
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .ai-thinking-strip-bar-fill {
            animation: none;
            width: 100%;
            opacity: 0.55;
        }
    }
    .hint {
        margin: 0;
        font-size: 0.9rem;
        color: #94a3b8;
        text-align: center;
    }
</style>
