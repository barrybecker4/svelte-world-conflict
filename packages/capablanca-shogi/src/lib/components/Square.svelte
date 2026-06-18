<script lang="ts">
    import type { Piece } from '$lib/game/types';
    import PieceIcon from './PieceIcon.svelte';

    interface Props {
        piece: Piece | null;
        isLight: boolean;
        isSelected?: boolean;
        isTarget?: boolean;
        isLastMove?: boolean;
        isDropTarget?: boolean;
        isPendingPawn?: boolean;
        squareSize: number;
        draggable?: boolean;
        onclick?: () => void;
        ondragstart?: (e: DragEvent) => void;
        ondragover?: (e: DragEvent) => void;
        ondrop?: (e: DragEvent) => void;
        ondragend?: () => void;
    }

    let {
        piece,
        isLight,
        isSelected = false,
        isTarget = false,
        isLastMove = false,
        isDropTarget = false,
        isPendingPawn = false,
        squareSize,
        draggable = false,
        onclick,
        ondragstart,
        ondragover,
        ondrop,
        ondragend
    }: Props = $props();
</script>

<button
    class="square"
    class:light={isLight}
    class:dark={!isLight}
    class:selected={isSelected}
    class:last-move={isLastMove}
    class:pending-pawn={isPendingPawn}
    style="width: {squareSize}px; height: {squareSize}px;"
    draggable={draggable}
    {onclick}
    {ondragstart}
    {ondragover}
    {ondrop}
    {ondragend}
    type="button"
>
    {#if piece}
        <PieceIcon type={piece.type} player={piece.player} size={squareSize * 0.82} />
    {/if}

    {#if isTarget && !piece}
        <span class="dot" style="width: {squareSize * 0.28}px; height: {squareSize * 0.28}px;"></span>
    {:else if (isTarget || isDropTarget) && piece}
        <span class="capture-ring" style="width: {squareSize * 0.82}px; height: {squareSize * 0.82}px;"></span>
    {/if}
</button>

<style>
    .square {
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        cursor: pointer;
        padding: 0;
        border: none;
        transition: background-color 0.1s;
        flex-shrink: 0;
    }

    .square:focus-visible {
        outline: 2px solid #38bdf8;
        outline-offset: -2px;
        z-index: 2;
    }

    .light { background-color: #f0d9b5; }
    .dark  { background-color: #b58863; }

    .selected  { background-color: #7fc97f !important; }
    .last-move { background-color: #cdd56e !important; }
    .pending-pawn { background-color: #f6d860 !important; }

    .dot {
        border-radius: 50%;
        background: rgba(0, 0, 0, 0.25);
        pointer-events: none;
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
    }

    .capture-ring {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        border-radius: 50%;
        border: 3px solid rgba(0, 0, 0, 0.35);
        pointer-events: none;
    }
</style>
