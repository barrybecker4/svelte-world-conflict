<script lang="ts">
    import type { Piece } from '#lib/game/types.js';
    import PieceIcon from './PieceIcon.svelte';

    interface Props {
        piece: Piece | null;
        isLight: boolean;
        isSelected?: boolean;
        isTarget?: boolean;
        isLastMove?: boolean;
        isDropTarget?: boolean;
        isPendingPawn?: boolean;
        isPendingAiFrom?: boolean;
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
        isPendingAiFrom = false,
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
    class:pending-ai={isPendingAiFrom}
    style="width: {squareSize}px; height: {squareSize}px;"
    {draggable}
    {onclick}
    {ondragstart}
    {ondragover}
    {ondrop}
    {ondragend}
    type="button"
>
    {#if piece}
        <PieceIcon type={piece.type} player={piece.player} size={squareSize * 0.92} />
    {/if}

    {#if (isTarget || isDropTarget) && !piece}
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

    .light {
        background-color: #f0d9b5;
    }
    .dark {
        background-color: #b58863;
    }

    .selected {
        background-color: #7fc97f !important;
    }
    .last-move {
        background-color: #cdd56e !important;
    }
    .pending-pawn {
        background-color: #f6d860 !important;
    }

    .pending-ai {
        animation: ai-pulse 0.45s ease-in-out infinite alternate;
    }

    @keyframes ai-pulse {
        from {
            background-color: rgba(251, 191, 36, 0.25);
            box-shadow: inset 0 0 0 2px rgba(251, 191, 36, 0.4);
        }
        to {
            background-color: rgba(251, 191, 36, 0.65);
            box-shadow:
                inset 0 0 14px rgba(251, 191, 36, 0.8),
                0 0 12px rgba(251, 191, 36, 0.5);
        }
    }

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
