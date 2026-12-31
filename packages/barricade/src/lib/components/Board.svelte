<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { BarricadeState, Cell, Wall, WallIssue } from '#lib/game/types.js';
    import { aimableWallSlots, legalPawnDestinations, sameCell, wallIssue, wallIssueMessage } from '#lib/game/rules.js';
    import {
        boardLayoutKey,
        cellFromPointer,
        findPawnsAt,
        homeOwnerAt,
        isDestinationCell,
        orderPawnsForDisplay,
        wallHitStyle
    } from './boardModel';
    import { BOARD_GAP, BOARD_PAD, fitCellSize } from './boardFit';

    interface Props {
        position: BarricadeState;
        interactive: boolean;
        travel?: { from: Cell; to: Cell; seat: 0 | 1; at: 'start' | 'end' } | null;
        previewWall?: Wall | null;
        onPawn: (from: Cell, to: Cell, gesture: 'drag' | 'click') => void;
        onWall: (wall: Wall) => void;
        onWallBlocked?: (message: string) => void;
    }

    let { position, interactive, travel = null, previewWall = null, onPawn, onWall, onWallBlocked }: Props =
        $props();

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
    let hoverWall = $state<Wall | null>(null);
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
        const key = boardLayoutKey(position);
        if (layoutKey === key) return;
        layoutKey = key;
        selected = null;
        drag = null;
        hover = null;
        hoverWall = null;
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
    const wallTargets = $derived(
        position.phase === 'wall' && interactive
            ? aimableWallSlots(position).map(wall => ({
                  wall,
                  issue: wallIssue(position, wall)
              }))
            : ([] as { wall: Wall; issue: WallIssue | null }[])
    );
    const hoverWallIssue = $derived(
        hoverWall
            ? (wallTargets.find(
                  t =>
                      t.wall.orientation === hoverWall.orientation &&
                      t.wall.r === hoverWall.r &&
                      t.wall.c === hoverWall.c
              )?.issue ?? null)
            : null
    );
    const showPulse = $derived(
        position.phase === 'pawn' &&
            position.winner === null &&
            travel === null &&
            drag?.moved !== true &&
            !suppressPulse
    );

    function pawnsAt(r: number, c: number) {
        return orderPawnsForDisplay(findPawnsAt(position.pawns, r, c), position.winner);
    }

    /** Prefer the current seat's pawn when two share a cell (win stack). */
    function pawnAt(r: number, c: number) {
        const stacked = findPawnsAt(position.pawns, r, c);
        return stacked.find(p => p.seat === seat) ?? stacked[0] ?? null;
    }

    function isDest(r: number, c: number): boolean {
        return isDestinationCell(dests, r, c);
    }

    function cellAt(clientX: number, clientY: number): Cell | null {
        if (!boardEl) return null;
        return cellFromPointer(clientX, clientY, boardEl.getBoundingClientRect(), pad, step, cell);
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
        return wallHitStyle(wall, pad, step, cell, gap, wallHit);
    }

    function pickWall(wall: Wall, issue: WallIssue | null) {
        if (issue) {
            onWallBlocked?.(wallIssueMessage(issue));
            return;
        }
        onWall(wall);
    }

    const rows = Array.from({ length: 14 }, (_, r) => r);
    const cols = Array.from({ length: 11 }, (_, c) => c);
</script>

<div class="fit" bind:clientWidth={stageWidth} bind:clientHeight={stageHeight}>
<div
    class="board"
    class:dragging={drag !== null}
    class:wall-phase={position.phase === 'wall' && interactive}
    class:preview-amber={position.phase === 'wall' && seat === 0}
    class:preview-cyan={position.phase === 'wall' && seat === 1}
    bind:this={boardEl}
    style:width="{pad * 2 + 11 * step - gap}px"
    style:height="{pad * 2 + 14 * step - gap}px"
    style:--pawn="{Math.max(22, Math.round(cell / 2))}px"
    data-testid="board"
>
    {#each rows as r (r)}
        {#each cols as c (c)}
            {@const cellPawns = pawnsAt(r, c)}
            {@const pawn = cellPawns.find(p => p.seat === seat) ?? cellPawns[0] ?? null}
            {@const home = homeOwnerAt(r, c)}
            {@const dest = isDest(r, c)}
            <button
                type="button"
                class="cell"
                class:dest={dest}
                class:dest-occupied={dest && cellPawns.length > 0}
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
                aria-label={cellPawns.length
                    ? `Pawns of seats ${cellPawns.map(p => p.seat + 1).join(' and ')}`
                    : `Square ${r + 1}, ${c + 1}`}
                onpointerdown={e => onCellPointerDown(e, r, c)}
                onclick={() => clickCell(r, c)}
            >
                {#each cellPawns as cellPawn, stackIndex ( `${cellPawn.seat}-${cellPawn.index}` )}
                    <span
                        class="pawn"
                        class:amber={cellPawn.seat === 0}
                        class:cyan={cellPawn.seat === 1}
                        class:stacked={cellPawns.length > 1}
                        class:stack-back={cellPawns.length > 1 && stackIndex === 0}
                        class:stack-front={cellPawns.length > 1 && stackIndex === cellPawns.length - 1}
                        class:lifted={drag?.moved === true &&
                            drag.index === cellPawn.index &&
                            cellPawn.seat === seat}
                        class:pulse={showPulse && cellPawn.seat === seat}
                        class:traveling={travel !== null &&
                            cellPawn.seat === travel.seat &&
                            travel.from.r === r &&
                            travel.from.c === c}
                        data-testid="pawn-{cellPawn.seat}-{cellPawn.index}"
                    ></span>
                {/each}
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
            class:amber={wall.placedBy === 0}
            class:cyan={wall.placedBy === 1}
            style={wallStyle(wall)}
            aria-hidden="true"
        ></div>
    {/each}

    {#if previewWall}
        <div
            class="wall placed arriving"
            class:horizontal={previewWall.orientation === 'horizontal'}
            class:amber={seat === 0}
            class:cyan={seat === 1}
            style={wallStyle(previewWall)}
            data-testid="wall-arriving"
            aria-hidden="true"
        ></div>
    {/if}

    {#if hoverWall && !previewWall && hoverWallIssue}
        <div
            class="wall placed hover-preview invalid"
            class:horizontal={hoverWall.orientation === 'horizontal'}
            style={wallStyle(hoverWall)}
            data-testid="wall-hover-invalid"
            aria-hidden="true"
        ></div>
    {/if}

    {#each wallTargets as { wall, issue } (`hit-${wall.orientation}-${wall.r}-${wall.c}`)}
        <button
            type="button"
            class="wall hit"
            class:horizontal={wall.orientation === 'horizontal'}
            class:illegal={issue !== null}
            style={wallStyle(wall)}
            data-testid={wall.orientation === 'vertical' ? `wall-v-${wall.r}-${wall.c}` : `wall-h-${wall.r}-${wall.c}`}
            aria-label={wall.orientation === 'vertical'
                ? `Vertical wall at row ${wall.r + 1}, column ${wall.c + 1}`
                : `Horizontal wall at row ${wall.r + 1}, column ${wall.c + 1}`}
            onpointerenter={() => {
                hoverWall = wall;
            }}
            onpointerleave={() => {
                if (
                    hoverWall?.orientation === wall.orientation &&
                    hoverWall.r === wall.r &&
                    hoverWall.c === wall.c
                ) {
                    hoverWall = null;
                }
            }}
            onclick={() => pickWall(wall, issue)}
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
        height: 100%;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .board {
        position: relative;
        overflow: hidden;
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
        background: color-mix(in srgb, var(--player-0-color) 16%, transparent);
    }
    .cell.home-cyan {
        background: color-mix(in srgb, var(--player-1-color) 16%, transparent);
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
        border: 4px solid var(--player-0-color);
    }
    .cell.home-cyan::before {
        border: 4px solid var(--player-1-color);
    }
    .cell.mine {
        touch-action: none;
        cursor: grab;
    }
    .board.dragging .cell.mine {
        cursor: grabbing;
    }
    .cell.dest {
        background: color-mix(in srgb, var(--game-accent) 10%, transparent);
    }
    .cell.dest::after {
        content: '';
        position: absolute;
        left: 50%;
        top: 50%;
        z-index: 4;
        width: 6px;
        height: 6px;
        transform: translate(-50%, -50%);
        border-radius: 999px;
        background: color-mix(in srgb, var(--game-accent-soft) 50%, transparent);
        pointer-events: none;
    }
    .cell.dest.dest-occupied {
        box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--game-accent-soft) 85%, transparent);
    }
    .cell.dest.dest-occupied::after {
        width: 10px;
        height: 10px;
        background: color-mix(in srgb, var(--game-accent-soft) 90%, white);
        box-shadow: 0 0 0 2px color-mix(in srgb, #0f172a 70%, transparent);
    }
    .cell.dest.hot {
        background: color-mix(in srgb, var(--game-accent) 18%, transparent);
    }
    .cell.dest.hot::after {
        width: 8px;
        height: 8px;
        background: color-mix(in srgb, var(--game-accent-soft) 75%, transparent);
    }
    .cell.dest.dest-occupied.hot::after {
        width: 12px;
        height: 12px;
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
    .pawn.stacked {
        position: absolute;
        width: calc(var(--pawn, 22px) * 0.88);
        height: calc(var(--pawn, 22px) * 0.88);
    }
    .pawn.stack-back {
        left: 18%;
        top: 18%;
        z-index: 2;
    }
    .pawn.stack-front {
        right: 14%;
        bottom: 14%;
        left: auto;
        top: auto;
        z-index: 3;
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
            0 0 0 0.06em color-mix(in srgb, var(--player-0-color) 95%, transparent),
            0 0 0.1em 0 color-mix(in srgb, var(--player-0-color) 55%, transparent);
    }
    .pawn.pulse.cyan::after {
        box-shadow:
            0 0 0 0.06em color-mix(in srgb, var(--player-1-color) 95%, transparent),
            0 0 0.1em 0 color-mix(in srgb, var(--player-1-color) 55%, transparent);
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
        background: var(--player-0-color);
    }
    .pawn.cyan {
        background: var(--player-1-color);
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
        pointer-events: none;
        box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.35);
    }
    .wall.placed.amber {
        background: var(--player-0-color);
    }
    .wall.placed.cyan {
        background: var(--player-1-color);
    }
    .wall.placed:not(.amber):not(.cyan):not(.invalid) {
        background: #94a3b8;
    }
    .wall.hover-preview.invalid {
        z-index: 5;
        pointer-events: none;
        opacity: 0.92;
        background: repeating-linear-gradient(
            -45deg,
            color-mix(in srgb, #ef4444 88%, #450a0a),
            color-mix(in srgb, #ef4444 88%, #450a0a) 5px,
            color-mix(in srgb, #7f1d1d 88%, #450a0a) 5px,
            color-mix(in srgb, #7f1d1d 88%, #450a0a) 10px
        );
        box-shadow:
            inset 0 0 0 2px rgba(254, 202, 202, 0.85),
            0 0 0 1px rgba(15, 23, 42, 0.45);
    }
    .wall.hit.illegal::after {
        background: color-mix(in srgb, #ef4444 45%, transparent);
    }
    .board.preview-amber .wall.hit.illegal:hover::after,
    .board.preview-amber .wall.hit.illegal:focus-visible::after,
    .board.preview-cyan .wall.hit.illegal:hover::after,
    .board.preview-cyan .wall.hit.illegal:focus-visible::after {
        background: color-mix(in srgb, #ef4444 65%, transparent);
        box-shadow: 0 0 0 2px color-mix(in srgb, #ef4444 55%, transparent);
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
        transform-origin: center;
    }
    @keyframes wall-place {
        from {
            opacity: 0;
            transform: scale(0.72);
        }
        to {
            opacity: 1;
            transform: scale(1);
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
        pointer-events: none;
        opacity: 0.55;
    }
    .board.preview-amber .wall.hit::after {
        background: color-mix(in srgb, var(--player-0-color) 40%, transparent);
    }
    .board.preview-cyan .wall.hit::after {
        background: color-mix(in srgb, var(--player-1-color) 40%, transparent);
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
        opacity: 0.85;
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--game-accent-soft) 65%, transparent);
    }
    .board.preview-amber .wall.hit:hover::after,
    .board.preview-amber .wall.hit:focus-visible::after {
        background: color-mix(in srgb, var(--player-0-color) 55%, transparent);
    }
    .board.preview-cyan .wall.hit:hover::after,
    .board.preview-cyan .wall.hit:focus-visible::after {
        background: color-mix(in srgb, var(--player-1-color) 55%, transparent);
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
