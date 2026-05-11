<script lang="ts">
    import type { Snippet } from 'svelte';
    import { activeMoveEndpoints, listLoopClosingSecondCells, collapseCycleMoveIds } from '$lib/game/logic';
    import type { CellState, QuantumTTTState } from '$lib/game/types';
    import { PLAYER_COLORS } from '$lib/game/constants';
    import QuantumMarkGraphic from '$lib/components/QuantumMarkGraphic.svelte';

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
    /** All move ids in this cell — highlight every link touching the hovered square */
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

    function cellLinkTooltip(cell: CellState, i: number): string {
        if (!cell.spooky.length) return '';
        const parts: string[] = [];
        for (const s of cell.spooky) {
            const row = links.find(([id]) => id === s.moveId);
            if (!row) continue;
            const [, [a, b]] = row;
            const other = a === i ? b : a;
            parts.push(`${s.player} ${s.moveId} ↔ square ${other + 1}`);
        }
        return parts.join(' · ');
    }

    function cellDimmed(i: number, cell: CellState): boolean {
        if (highlightedMoveIds.length === 0) return false;
        if (cell.spooky.some((s) => highlightedSet.has(s.moveId))) return false;
        if (selectedCell !== null && loopClosingSecondCells.includes(i)) return false;
        return true;
    }

    const isChooser = $derived(
        quantumState.phase === 'collapse_choice' && quantumState.chooserSlot === mySlotIndex
    );

    const markColor = (player: 'X' | 'O') => (player === 'X' ? PLAYER_COLORS[0] : PLAYER_COLORS[1]);

    function cellCenterPct(i: number): [number, number] {
        const col = i % 3;
        const row = Math.floor(i / 3);
        return [((col + 0.5) / 3) * 100, ((row + 0.5) / 3) * 100];
    }

    function linkPath(a: number, b: number): string {
        const [x1, y1] = cellCenterPct(a);
        const [x2, y2] = cellCenterPct(b);
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const ox = (-dy / len) * 4;
        const oy = (dx / len) * 4;
        const cx = mx + ox;
        const cy = my + oy;
        return `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
    }

    function classicalBlocked(cell: CellState): boolean {
        return cell.classical !== null;
    }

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

    const winnerMark = $derived(
        quantumState.winner === 0 ? 'X' : quantumState.winner === 1 ? 'O' : ''
    );
    const winnerName = $derived(
        quantumState.winner !== null && quantumState.winner !== 'draw'
            ? (players?.find((p) => p.slotIndex === quantumState.winner)?.name ?? 'Opponent')
            : ''
    );
    const isWinner = $derived(
        quantumState.winner !== null &&
            quantumState.winner !== 'draw' &&
            quantumState.winner === mySlotIndex
    );
    const isLoser = $derived(
        quantumState.winner !== null &&
            quantumState.winner !== 'draw' &&
            quantumState.winner !== mySlotIndex
    );

    const showBoardHelp = $derived(
        quantumState.phase === 'playing' && quantumState.winner === null
    );
    const showCollapsePick = $derived(
        quantumState.phase === 'collapse_choice' &&
            quantumState.collapseOptions &&
            isChooser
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
        <div class="g-status">
            {#if quantumState.winner !== null}
                <p class="result">
                    {#if quantumState.winner === 'draw'}
                        Draw.
                    {:else if isWinner}
                        You won.
                    {:else if isLoser && players?.length}
                        You lose. {winnerName} ({winnerMark}) wins.
                    {:else}
                        {winnerMark} wins.
                    {/if}
                </p>
                {#if quantumState.outcomeDetail && quantumState.outcomeDetail.lines.length > 0}
                    <div class="outcome-detail" role="region" aria-label="Scoring detail">
                        <p class="outcome-lead">{quantumState.outcomeDetail.explanation}</p>
                        <ul>
                            {#each quantumState.outcomeDetail.lines as L}
                                <li>
                                    Row for {L.playerMark}: cells {L.cells.map((c) => c + 1).join(', ')} — peak move
                                    <strong>{L.maxMoveId}</strong>
                                </li>
                            {/each}
                        </ul>
                        <p class="points">
                            Points — X (slot 0): <strong>{quantumState.outcomeDetail.points[0]}</strong>, O (slot 1):
                            <strong>{quantumState.outcomeDetail.points[1]}</strong>
                        </p>
                    </div>
                {/if}
            {:else if quantumState.phase === 'collapse_choice'}
                <p class="turn urgency">
                    {#if isChooser}
                        A loop formed. Choose how the linked marks settle (you lock one branch; the rest follows).
                    {:else}
                        Opponent is resolving the loop…
                    {/if}
                </p>
            {:else}
                <p class="turn">
                    Turn: {quantumState.currentPlayer === 0 ? 'X' : 'O'}
                    {#if canPickSpooky}
                        — Select <strong>two</strong> empty squares to make a linked pair.
                    {/if}
                </p>
            {/if}
        </div>

        {#if showRail}
            <aside class="g-rail" aria-label="Rules and loop resolution">
                {#if showBoardHelp}
                    <div class="board-help" role="note">
                        <p>
                            <strong>Links</strong> — matching numbers are one move; each curve joins that move’s two
                            squares.
                        </p>
                        <p>
                            <strong>Loops</strong> — a loop appears when your <em>new</em> link connects two squares that
                            were <em>already</em> joined by a chain of other links (the smallest case is three links
                            around a triangle). Then the board collapses.
                        </p>
                        {#if canPickSpooky && selectedCell !== null}
                            {#if loopClosingSecondCells.length > 0}
                                <p class="help-hot">
                                    <span class="help-ring" aria-hidden="true"></span>
                                    Green dashed lines and pulsing rings: second tap there <strong>closes a loop</strong>
                                    and triggers collapse.
                                </p>
                            {:else}
                                <p class="help-warm">
                                    From this first square, no empty square would close a loop — tap it again to pick a
                                    different first square.
                                </p>
                            {/if}
                        {/if}
                    </div>
                {/if}
                {#if showCollapsePick}
                    <div class="collapse-pick">
                        <p class="collapse-title">Pick one outcome:</p>
                        <div class="collapse-options">
                            {#each quantumState.collapseOptions as opt}
                                <div class="collapse-card">
                                    <p class="collapse-summary">{opt.summaryLine}</p>
                                    <div class="mini-board">
                                        {#each opt.cellsAfter as c, i}
                                            <div class="mini-cell">
                                                {#if c.classical}
                                                    <QuantumMarkGraphic
                                                        player={c.classical.player}
                                                        moveId={c.classical.moveId}
                                                        variant="classical"
                                                        size="mini"
                                                    />
                                                {:else}
                                                    {#each c.spooky as s}
                                                        <QuantumMarkGraphic
                                                            player={s.player}
                                                            moveId={s.moveId}
                                                            variant="spooky"
                                                            size="mini"
                                                        />
                                                    {/each}
                                                {/if}
                                            </div>
                                        {/each}
                                    </div>
                                    <button
                                        type="button"
                                        class="collapse-btn"
                                        onclick={() => onCollapse(opt.index)}>Use this outcome</button
                                    >
                                </div>
                            {/each}
                        </div>
                    </div>
                {/if}
            </aside>
        {/if}

        <div class="g-board">
            <div class="board-shell">
                <svg class="links-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    {#if canPickSpooky && selectedCell !== null && loopClosingSecondCells.length > 0}
                        {#each loopClosingSecondCells as target (target)}
                            <path
                                d={linkPath(selectedCell, target)}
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
                    {#each links as [moveId, [a, b]] (moveId)}
                        {@const player = quantumState.cells[a].spooky.find((s) => s.moveId === moveId)?.player ??
                            quantumState.cells[b].spooky.find((s) => s.moveId === moveId)?.player ??
                            'X'}
                        {@const stroke = markColor(player)}
                        {@const hi = highlightedSet.has(moveId)}
                        {@const dim = highlightedMoveIds.length > 0 && !hi}
                        {@const loopEm =
                            quantumState.phase === 'collapse_choice' &&
                            collapseLoopMoveIdSet !== null &&
                            collapseLoopMoveIdSet.has(moveId)}
                        {@const collapseBranchDim =
                            quantumState.phase === 'collapse_choice' &&
                            collapseLoopMoveIdSet !== null &&
                            !collapseLoopMoveIdSet.has(moveId) &&
                            !hi}
                        {#if loopEm && !hi}
                            <path
                                d={linkPath(a, b)}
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
                                d={linkPath(a, b)}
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
                            d={linkPath(a, b)}
                            fill="none"
                            stroke={stroke}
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
                <div class="board">
                    {#each quantumState.cells as cell, i}
                        <button
                            type="button"
                            class="cell"
                            class:no-anim={reduceMotion}
                            class:selected={selectedCell === i}
                            class:playable={canPickSpooky && !classicalBlocked(cell)}
                            class:dim-cell={cellDimmed(i, cell)}
                            class:link-endpoint={highlightedMoveIds.length > 0 &&
                                cell.spooky.some((s) => highlightedSet.has(s.moveId))}
                            class:loop-closer={canPickSpooky &&
                                selectedCell !== null &&
                                loopClosingSecondCells.includes(i)}
                            class:cell-classical-x={cell.classical?.player === 'X'}
                            class:cell-classical-o={cell.classical?.player === 'O'}
                            disabled={!canPickSpooky || classicalBlocked(cell)}
                            title={cellLinkTooltip(cell, i)}
                            onclick={() => handleCellClick(i)}
                            onmouseenter={() => {
                                highlightedMoveIds = cell.spooky.map((s) => s.moveId);
                            }}
                            onmouseleave={() => {
                                highlightedMoveIds = [];
                            }}
                        >
                            {#if cell.classical}
                                <span class="sr-only"
                                    >{cell.classical.player} move {cell.classical.moveId}, collapsed</span
                                >
                                <QuantumMarkGraphic
                                    player={cell.classical.player}
                                    moveId={cell.classical.moveId}
                                    variant="classical"
                                    animateEntrance={!reduceMotion}
                                />
                            {/if}
                            {#each cell.spooky as s}
                                <span class="sr-only">{s.player} move {s.moveId}, entangled</span>
                                <QuantumMarkGraphic player={s.player} moveId={s.moveId} variant="spooky" />
                            {/each}
                            {#if !cell.classical && cell.spooky.length === 0}
                                <span class="empty">&nbsp;</span>
                            {/if}
                        </button>
                    {/each}
                </div>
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
        /* Board size scales with the viewport but is capped so it never
           dominates large screens. The 60vh constraint keeps the square
           board on-screen on short/laptop viewports. */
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
            max-width: min(920px, 100%);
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
    .g-status {
        grid-area: status;
        width: 100%;
        max-width: var(--board-size);
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 0.75rem;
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
    .g-rail .board-help {
        max-width: none;
        border: none;
        background: transparent;
        padding: 0;
    }
    .g-rail .collapse-pick {
        width: 100%;
    }
    @media (min-width: 992px) {
        .layout-main:not(.layout-main--solo).layout-main--has-footer {
            grid-template-columns: var(--board-size) minmax(240px, 320px);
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
            grid-template-columns: var(--board-size) minmax(240px, 320px);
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
        .layout-main:not(.layout-main--solo) .collapse-options {
            grid-template-columns: 1fr;
        }
    }
    .result,
    .turn {
        margin: 0;
        font-size: 1.15rem;
        text-align: center;
    }
    .urgency {
        color: #fbbf24;
    }
    .board-help {
        box-sizing: border-box;
        width: 100%;
        max-width: var(--board-size);
        padding: 0.65rem 0.8rem;
        border-radius: 8px;
        background: #0f172a;
        border: 1px solid #334155;
        font-size: 0.8rem;
        line-height: 1.45;
        color: #cbd5e1;
    }
    .board-help p {
        margin: 0 0 0.5rem;
    }
    .board-help p:last-child {
        margin-bottom: 0;
    }
    .board-help strong {
        color: #e2e8f0;
    }
    .help-hot {
        color: #bbf7d0;
    }
    .help-warm {
        color: #fde68a;
    }
    .help-ring {
        display: inline-block;
        width: 0.55rem;
        height: 0.55rem;
        border-radius: 999px;
        background: #4ade80;
        margin-right: 0.35rem;
        vertical-align: middle;
        box-shadow: 0 0 0 2px rgba(74, 222, 128, 0.45);
    }
    .loop-preview {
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
    @keyframes loop-ring {
        0%,
        100% {
            box-shadow: 0 0 0 2px rgba(74, 222, 128, 0.35);
        }
        50% {
            box-shadow: 0 0 0 5px rgba(74, 222, 128, 0.55);
        }
    }
    .outcome-detail {
        width: 100%;
        padding: 0.75rem 1rem;
        border-radius: 8px;
        background: #0f172a;
        border: 1px solid #334155;
        font-size: 0.95rem;
    }
    .outcome-detail ul {
        margin: 0.5rem 0;
        padding-left: 1.25rem;
    }
    .outcome-lead {
        margin: 0;
    }
    .points {
        margin: 0.5rem 0 0;
    }
    .board-shell {
        position: relative;
        width: 100%;
        max-width: var(--board-size);
    }
    .links-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 1;
    }
    .link-path {
        transition: stroke-opacity 0.2s ease, stroke-width 0.2s ease;
    }
    .link-path.no-anim {
        transition: none;
    }
    .board {
        position: relative;
        z-index: 2;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        grid-template-rows: repeat(3, auto);
        --board-gap: clamp(3px, 1%, 8px);
        gap: var(--board-gap);
        width: 100%;
        min-height: 0;
        container-type: inline-size;
        container-name: quantum-board;
    }
    .cell {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1px;
        width: 100%;
        /* At least square: column width ≈ (board inline size − two gaps) / 3 */
        min-height: calc((100cqi - 2 * var(--board-gap)) / 3);
        align-self: stretch;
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
    .hint {
        margin: 0;
        font-size: 0.9rem;
        color: #94a3b8;
        text-align: center;
    }
    .collapse-pick {
        width: 100%;
    }
    .collapse-title {
        margin: 0 0 0.5rem;
        font-size: 1rem;
    }
    .collapse-options {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.75rem;
    }
    @media (max-width: 520px) {
        .collapse-options {
            grid-template-columns: 1fr;
        }
    }
    .collapse-card {
        border: 1px solid #475569;
        border-radius: 8px;
        padding: 0.5rem;
        background: #1e293b;
    }
    .collapse-summary {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: #cbd5e1;
    }
    .mini-board {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        grid-template-rows: repeat(3, 1fr);
        gap: 2px;
        margin-bottom: 0.5rem;
        aspect-ratio: 1;
        width: 100%;
        max-width: 180px;
        margin-left: auto;
        margin-right: auto;
    }
    .mini-cell {
        min-height: 0;
        width: 100%;
        height: 100%;
        background: #0f172a;
        border-radius: 3px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 3px;
        gap: 1px;
        overflow: visible;
        box-sizing: border-box;
    }
    .collapse-btn {
        width: 100%;
        padding: 0.4rem;
        border-radius: 6px;
        border: none;
        background: #3b82f6;
        color: white;
        font-weight: 600;
        cursor: pointer;
    }
    .collapse-btn:hover {
        background: #2563eb;
    }
</style>
