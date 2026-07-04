<script lang="ts">
    import type { Player } from '$lib/game/entities/gameTypes';
    import TokenIcon from './TokenIcon.svelte';
    import { tick } from 'svelte';

    interface Props {
        boardRef: HTMLDivElement | null;
        player: Player;
        fromPosition: number;
        toPosition: number;
    }

    let { boardRef, player, fromPosition, toPosition }: Props = $props();

    const DIAGONAL_DURATION_MS = 1300;

    let tokenLeft = $state(0);
    let tokenTop = $state(0);
    let transition = $state('none');
    let measured = $state(false);

    $effect(() => {
        const ref = boardRef;
        const from = fromPosition;
        const to = toPosition;
        if (!ref) return;

        let cancelled = false;
        tick().then(() => {
            if (cancelled) return;
            const fromEl = ref.querySelector(`[data-space-position="${from}"]`);
            const toEl = ref.querySelector(`[data-space-position="${to}"]`);
            if (!fromEl || !toEl) return;

            const containerRect = ref.getBoundingClientRect();
            const fromRect = (fromEl as Element).getBoundingClientRect();
            const toRect = (toEl as Element).getBoundingClientRect();

            const startX = fromRect.left - containerRect.left + fromRect.width / 2;
            const startY = fromRect.top - containerRect.top + fromRect.height / 2;
            const endX = toRect.left - containerRect.left + toRect.width / 2;
            const endY = toRect.top - containerRect.top + toRect.height / 2;

            tokenLeft = startX;
            tokenTop = startY;
            transition = 'none';
            measured = true;

            requestAnimationFrame(() => {
                if (cancelled) return;
                requestAnimationFrame(() => {
                    if (cancelled) return;
                    tokenLeft = endX;
                    tokenTop = endY;
                    transition = `left ${DIAGONAL_DURATION_MS}ms ease-in-out, top ${DIAGONAL_DURATION_MS}ms ease-in-out`;
                });
            });
        });
        return () => {
            cancelled = true;
        };
    });
</script>

<div class="diagonal-overlay" aria-hidden="true">
    {#if measured}
        <div
            class="diagonal-overlay-token"
            style="left: {tokenLeft}px; top: {tokenTop}px; transform: translate(-50%, -50%); transition: {transition};"
        >
            <TokenIcon
                token={player.token}
                slotIndex={player.slotIndex}
                size="clamp(0.4em, min(2.5vw, 2.5vh), 5em)"
                emphasis="board"
            />
        </div>
    {/if}
</div>

<style>
    .diagonal-overlay {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 250;
    }

    .diagonal-overlay-token {
        position: absolute;
        z-index: 260;
        display: flex;
        align-items: center;
        justify-content: center;
    }
</style>
