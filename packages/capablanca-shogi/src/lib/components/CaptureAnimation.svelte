<script lang="ts">
    import PieceIcon from './PieceIcon.svelte';
    import type { Piece } from '#lib/game/types.js';

    interface Props {
        piece: Piece;
        startX: number;
        startY: number;
        endX: number;
        endY: number;
        size?: number;
        onDone: () => void;
    }

    let { piece, startX, startY, endX, endY, size = 44, onDone }: Props = $props();

    let atDest = $state(false);

    $effect(() => {
        atDest = false;
        let cancelled = false;
        const raf1 = requestAnimationFrame(() => {
            if (cancelled) return;
            requestAnimationFrame(() => {
                if (cancelled) return;
                atDest = true;
            });
        });
        const timeout = setTimeout(onDone, 580);
        return () => {
            cancelled = true;
            cancelAnimationFrame(raf1);
            clearTimeout(timeout);
        };
    });

    const dx = $derived(atDest ? endX - startX : 0);
    const dy = $derived(atDest ? endY - startY : 0);
    const opacity = $derived(atDest ? 0 : 1);
</script>

<div
    class="capture-fly"
    style="left: {startX - size / 2}px; top: {startY -
        size / 2}px; width: {size}px; height: {size}px; transform: translate({dx}px, {dy}px); opacity: {opacity};"
>
    <PieceIcon type={piece.type} player={piece.player} {size} />
</div>

<style>
    .capture-fly {
        position: fixed;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        z-index: 200;
        transition:
            transform 0.5s cubic-bezier(0.4, 0, 0.2, 1),
            opacity 0.45s ease-in 0.1s;
        will-change: transform, opacity;
        filter: drop-shadow(0 4px 18px rgba(255, 140, 0, 0.75));
    }
</style>
