<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { BarricadeState, Cell, Wall } from '$lib/game/types';
    import { HOMES, legalPawnDestinations, legalWalls, sameCell } from '$lib/game/rules';
    import { BOARD_GAP, BOARD_PAD, fitCellSize } from './boardFit';

    interface Props {
        position: BarricadeState;
        interactive: boolean;
        travel?: { from: Cell; to: Cell; seat: 0 | 1; at: 'start' | 'end' } | null;
        previewWall?: Wall | null;
        onPawn: (from: Cell, to: Cell, gesture: 'drag' | 'click') => void;
        onWall: (wall: Wall) => void;
    }

    let { position, interactive, travel = null, previewWall = null, onPawn, onWall }: Props = $props();

    const gap = BOARD_GAP;
    const pad = BOARD_PAD;
    const wallHit = 18;
    let stageWidth = $state(0);
    let stageHeight = $state(0);
    const cell = $derived(stageWidth > 0 && stageHeight > 0 ? fitCellSize(stageWidth, stageHeight) : 44);
    const step = $derived(cell + gap);

    let selected = $state<0 | 1 | null>(null);
    let boardEl = $state<HTMLDivElement | null>(null);
    let hover = $state<Cell | null>(null);
    let drag = $state<{
        pointerId: number;
        index: 0 | 1;
        startX: number;
        startY: number;
        x: number;
        y: number;
        moved: boolean;
    } | null>(null);
    let layoutKey = '';
    let suppressClick = false;
    let suppressPulse = $state(false);
    let listening = false;

    function detachDragListeners() {
        if (!listening || typeof window === 'undefined') return;
        listening = false;
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
    }

    function attachDragListeners() {
        if (listening || typeof window === 'undefined') return;
        listening = true;
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerCancel);
    }

    onDestroy(() => detachDragListeners());

    $effect(() => {
        const pawns = position.pawns
            .flat()
            .map(pawn => `${pawn.r},${pawn.c}`)
            .join('|');
        const key = `${position.phase}:${position.currentPlayer}:${position.winner}:${position.walls.length}:${pawns}`;
        if (layoutKey === key) return;
        layoutKey = key;
        selected = null;
        drag = null;
        hover = null;
        suppressPulse = false;
        detachDragListeners();
    });

    $effect(() => {
        if (interactive) suppressPulse = false;
    });

    const seat = $derived(position.currentPlayer);
    const from = $derived(selected === null ? null : position.pawns[seat][selected]);
    const dests = $derived(
        from && position.phase === 'pawn' && interactive ? legalPawnDestinations(position, from) : []
    );
    const walls = $derived(position.phase === 'wall' && interactive ? legalWalls(position) : []);
    const showPulse = $derived(
        position.phase === 'pawn' &&
            position.winner === null &&
            travel === null &&
            drag?.moved !== true &&
            !suppressPulse
    );

    function pawnAt(r: number, c: number): { seat: 0 | 1; index: 0 | 1 } | null {
        for (const owner of [0, 1] as const) {
            for (const index of [0, 1] as const) {
                const pawn = position.pawns[owner][index];
                if (pawn.r === r && pawn.c === c) return { seat: owner, index };
            }
        }
        return null;
    }

    function isDest(r: number, c: number): boolean {
        return dests.some(cellPos => cellPos.r === r && cellPos.c === c);
    }

    function homeOwner(r: number, c: number): 0 | 1 | null {
        if (HOMES[0].some(h => h.r === r && h.c === c)) return 0;
        if (HOMES[1].some(h => h.r === r && h.c === c)) return 1;
        return null;
    }

    function cellAt(clientX: number, clientY: number): Cell | null {
        if (!boardEl) return null;
        const rect = boardEl.getBoundingClientRect();
        const x = clientX - rect.left - pad;
        const y = clientY - rect.top - pad;
        const c = Math.floor(x / step);
        const r = Math.floor(y / step);
        if (r < 0 || c < 0 || r >= 14 || c >= 11) return null;
        const insideX = x - c * step;
        const insideY = y - r * step;
        if (insideX < 0 || insideY < 0 || insideX > cell || insideY > cell) return null;
        return { r, c };
    }

    function onCellPointerDown(event: PointerEvent, r: number, c: number) {
        if (event.button !== 0) return;
        if (!interactive || position.phase !== 'pawn' || position.winner !== null) return;
        const pawn = pawnAt(r, c);
        if (!pawn || pawn.seat !== seat) return;
        selected = pawn.index;
        hover = null;
        drag = {
            pointerId: event.pointerId,
            index: pawn.index,
            startX: event.clientX,
            startY: event.clientY,
            x: event.clientX,
            y: event.clientY,
            moved: false
        };
        attachDragListeners();
    }

    function onPointerMove(event: PointerEvent) {
        if (!drag || event.pointerId !== drag.pointerId) return;
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        const moved = drag.moved || dx * dx + dy * dy > 36;
        drag = { ...drag, x: event.clientX, y: event.clientY, moved };
        if (!moved) {
            hover = null;
            return;
        }
        const target = cellAt(event.clientX, event.clientY);
        const next = target && isDest(target.r, target.c) ? target : null;
        if (next?.r !== hover?.r || next?.c !== hover?.c) hover = next;
    }

    function onPointerUp(event: PointerEvent) {
        if (!drag || event.pointerId !== drag.pointerId) return;
        const fromCell = position.pawns[seat][drag.index];
        const moved = drag.moved;
        const target = cellAt(event.clientX, event.clientY);
        drag = null;
        hover = null;
        detachDragListeners();
        if (!moved || !target || !isDest(target.r, target.c)) return;
        suppressPulse = true;
        suppressClick = true;
        queueMicrotask(() => {
            suppressClick = false;
        });
        onPawn(fromCell, target, 'drag');
    }

    function onPointerCancel(event: PointerEvent) {
        if (!drag || event.pointerId !== drag.pointerId) return;
        drag = null;
        hover = null;
        detachDragListeners();
    }

    function clickCell(r: number, c: number) {
        if (suppressClick) return;
        if (!interactive || position.phase !== 'pawn' || position.winner !== null) return;
        const pawn = pawnAt(r, c);
        if (pawn && pawn.seat === seat) {
            selected = pawn.index;
            return;
        }
        if (!from || !isDest(r, c)) return;
        onPawn(from, { r, c }, 'click');
    }

    function wallStyle(wall: Wall): string {
        if (wall.orientation === 'horizontal') {
            const left = pad + wall.c * step;
            const top = pad + wall.r * step + cell + gap / 2 - wallHit / 2;
            return `left:${left}px;top:${top}px;width:${cell * 2 + gap}px;height:${wallHit}px;`;
        }
        const left = pad + wall.c * step + cell + gap / 2 - wallHit / 2;
        const top = pad + wall.r * step;
        return `left:${left}px;top:${top}px;width:${wallHit}px;height:${cell * 2 + gap}px;`;
    }

    const rows = Array.from({ length: 14 }, (_, r) => r);
    const cols = Array.from({ length: 11 }, (_, c) => c);
</script>

<div class="fit" bind:clientWidth={stageWidth} bind:clientHeight={stageHeight}>
<div
    class="board"
    class:dragging={drag !== null}
    bind:this={boardEl}
    style:width="{pad * 2 + 11 * step - gap}px"
    style:height="{pad * 2 + 14 * step - gap}px"
    style:--pawn="{Math.max(22, Math.round(cell / 2))}px"
    data-testid="board"
>
    {#each rows as r (r)}
        {#each cols as c (c)}
            {@const pawn = pawnAt(r, c)}
            {@const home = homeOwner(r, c)}
            <button
                type="button"
                class="cell"
                class:dest={isDest(r, c)}
                class:hot={hover?.r === r && hover?.c === c}
                class:mine={pawn?.seat === seat && interactive && position.phase === 'pawn'}
                class:home-amber={home === 0}
                class:home-cyan={home === 1}
                class:selected={from ? sameCell(from, { r, c }) : false}
                data-testid="cell-{r}-{c}"
                style:left="{pad + c * step}px"
                style:top="{pad + r * step}px"
                style:width="{cell}px"
                style:height="{cell}px"
                aria-label={pawn ? `Pawn of seat ${pawn.seat + 1}` : `Square ${r + 1}, ${c + 1}`}
                onpointerdown={e => onCellPointerDown(e, r, c)}
                onclick={() => clickCell(r, c)}
            >
                {#if pawn}
                    <span
                        class="pawn"
                        class:amber={pawn.seat === 0}
                        class:cyan={pawn.seat === 1}
                        class:lifted={drag?.moved === true && drag.index === pawn.index && pawn.seat === seat}
                        class:pulse={showPulse && pawn.seat === seat}
                        class:traveling={travel !== null &&
                            pawn.seat === travel.seat &&
                            travel.from.r === r &&
                            travel.from.c === c}
                        data-testid="pawn-{pawn.seat}-{pawn.index}"
                    ></span>
                {/if}
            </button>
        {/each}
    {/each}

    {#if travel}
        {@const travelCell = travel.at === 'end' ? travel.to : travel.from}
        <div
            class="pawn traveler"
            class:amber={travel.seat === 0}
            class:cyan={travel.seat === 1}
            style:left="{pad + travelCell.c * step + cell / 2}px"
            style:top="{pad + travelCell.r * step + cell / 2}px"
            data-testid="pawn-travel"
            aria-hidden="true"
        ></div>
    {/if}

    {#each position.walls as wall (`${wall.orientation}-${wall.r}-${wall.c}`)}
        <div
            class="wall placed"
            class:horizontal={wall.orientation === 'horizontal'}
            style={wallStyle(wall)}
            aria-hidden="true"
        ></div>
    {/each}

    {#if previewWall}
        <div
            class="wall placed arriving"
            class:horizontal={previewWall.orientation === 'horizontal'}
            style={wallStyle(previewWall)}
            data-testid="wall-arriving"
            aria-hidden="true"
        ></div>
    {/if}

    {#each walls as wall (`hit-${wall.orientation}-${wall.r}-${wall.c}`)}
        <button
            type="button"
            class="wall hit"
            class:horizontal={wall.orientation === 'horizontal'}
            style={wallStyle(wall)}
            data-testid={wall.orientation === 'vertical' ? `wall-v-${wall.r}-${wall.c}` : `wall-h-${wall.r}-${wall.c}`}
            aria-label={wall.orientation === 'vertical'
                ? `Vertical wall at row ${wall.r + 1}, column ${wall.c + 1}`
                : `Horizontal wall at row ${wall.r + 1}, column ${wall.c + 1}`}
            onclick={() => onWall(wall)}
        ></button>
    {/each}

    {#if drag?.moved}
        <div
            class="pawn ghost"
            class:amber={seat === 0}
            class:cyan={seat === 1}
            style:left="{drag.x}px"
            style:top="{drag.y}px"
        ></div>
    {/if}
</div>
</div>

<style>
    .fit {
        flex: 1 1 auto;
        min-width: 0;
        min-height: 0;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .board {
        position: relative;
        background: #0f172a;
        border-radius: 0.75rem;
        border: 1px solid #334155;
    }
    .cell {
        position: absolute;
        padding: 0;
        border: 1px solid #1e293b;
        border-radius: 0.35rem;
        background: #1e293b;
        display: grid;
        place-items: center;
    }
    .cell.home-amber {
        background: rgba(245, 158, 11, 0.16);
    }
    .cell.home-cyan {
        background: rgba(34, 211, 238, 0.16);
    }
    .cell.home-amber::before,
    .cell.home-cyan::before {
        content: '';
        position: absolute;
        inset: 14%;
        border-radius: 999px;
        pointer-events: none;
        z-index: 1;
    }
    .cell.home-amber::before {
        border: 4px solid #f59e0b;
    }
    .cell.home-cyan::before {
        border: 4px solid #22d3ee;
    }
    .cell.mine {
        touch-action: none;
        cursor: grab;
    }
    .board.dragging .cell.mine {
        cursor: grabbing;
    }
    .cell.dest {
        background: rgba(245, 158, 11, 0.1);
    }
    .cell.dest::after {
        content: '';
        position: absolute;
        left: 50%;
        top: 50%;
        width: 6px;
        height: 6px;
        transform: translate(-50%, -50%);
        border-radius: 999px;
        background: rgba(251, 191, 36, 0.5);
        pointer-events: none;
    }
    .cell.dest.hot {
        background: rgba(245, 158, 11, 0.18);
    }
    .cell.dest.hot::after {
        width: 8px;
        height: 8px;
        background: rgba(251, 191, 36, 0.75);
    }
    .cell.selected {
        outline: 2px solid var(--game-accent);
        outline-offset: -2px;
    }
    .cell:focus-visible,
    .wall.hit:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 2px;
        z-index: 3;
    }
    .pawn {
        position: relative;
        z-index: 2;
        width: var(--pawn, 22px);
        height: var(--pawn, 22px);
        font-size: var(--pawn, 22px);
        border-radius: 999px;
        box-shadow: inset 0 0 0 2px rgba(15, 23, 42, 0.45);
        pointer-events: none;
    }
    .pawn.pulse::after {
        content: '';
        position: absolute;
        inset: -6%;
        border-radius: inherit;
        z-index: -1;
        pointer-events: none;
        animation: pawn-pulse 1.2s ease-in-out infinite;
    }
    .pawn.pulse.amber::after {
        box-shadow:
            0 0 0 0.06em rgba(245, 158, 11, 0.95),
            0 0 0.1em 0 rgba(245, 158, 11, 0.55);
    }
    .pawn.pulse.cyan::after {
        box-shadow:
            0 0 0 0.06em rgba(34, 211, 238, 0.95),
            0 0 0.1em 0 rgba(34, 211, 238, 0.55);
    }
    @keyframes pawn-pulse {
        0%,
        100% {
            opacity: 0.35;
        }
        50% {
            opacity: 1;
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .pawn.pulse::after {
            animation: none;
            opacity: 0.9;
        }
    }
    .pawn.traveling {
        visibility: hidden;
    }
    .pawn.traveler {
        position: absolute;
        z-index: 6;
        transform: translate(-50%, -50%);
        transition:
            left 420ms ease-in-out,
            top 420ms ease-in-out;
    }
    .pawn.amber {
        background: #f59e0b;
    }
    .pawn.cyan {
        background: #22d3ee;
    }
    .pawn.lifted {
        opacity: 0.35;
    }
    .pawn.ghost {
        position: fixed;
        z-index: 20;
        transform: translate(-50%, -50%);
        pointer-events: none;
        opacity: 0.92;
    }
    .wall {
        position: absolute;
        z-index: 2;
        border-radius: 999px;
    }
    .wall.placed {
        background: #e2e8f0;
        pointer-events: none;
    }
    .wall.placed.horizontal {
        height: 8px !important;
        margin-top: 5px;
    }
    .wall.placed:not(.horizontal) {
        width: 8px !important;
        margin-left: 5px;
    }
    .wall.arriving {
        animation: wall-place 240ms ease-out;
    }
    @keyframes wall-place {
        from {
            opacity: 0;
            scale: 0.72;
        }
        to {
            opacity: 1;
            scale: 1;
        }
    }
    .wall.hit {
        padding: 0;
        border: 0;
        background: transparent;
        min-width: 18px;
        min-height: 18px;
    }
    .wall.hit::after {
        content: '';
        position: absolute;
        border-radius: 999px;
        background: rgba(251, 191, 36, 0.45);
        pointer-events: none;
    }
    .wall.hit.horizontal::after {
        left: 6px;
        right: 6px;
        top: 50%;
        height: 2px;
        transform: translateY(-50%);
    }
    .wall.hit:not(.horizontal)::after {
        top: 6px;
        bottom: 6px;
        left: 50%;
        width: 2px;
        transform: translateX(-50%);
    }
    .wall.hit:hover,
    .wall.hit:focus-visible {
        z-index: 4;
    }
    .wall.hit:hover::after,
    .wall.hit:focus-visible::after {
        background: #e2e8f0;
        box-shadow: 0 0 0 2px #fbbf24;
    }
    .wall.hit.horizontal:hover::after,
    .wall.hit.horizontal:focus-visible::after {
        left: 0;
        right: 0;
        height: 8px;
    }
    .wall.hit:not(.horizontal):hover::after,
    .wall.hit:not(.horizontal):focus-visible::after {
        top: 0;
        bottom: 0;
        width: 8px;
    }
</style>
