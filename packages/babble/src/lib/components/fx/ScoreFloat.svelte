<script lang="ts">
    import { onMount } from 'svelte';

    interface Props {
        fromX: number;
        fromY: number;
        toX: number;
        toY: number;
        text: string;
        /** Delay before flying to the score (ms). */
        holdMs?: number;
        /** Flight duration (ms). */
        flyMs?: number;
        color?: string;
        onArrive?: () => void;
        onDone?: () => void;
    }

    let {
        fromX,
        fromY,
        toX,
        toY,
        text,
        holdMs = 500,
        flyMs = 550,
        color = 'var(--game-accent-secondary, #a3e635)',
        onArrive,
        onDone
    }: Props = $props();

    let phase = $state<'hold' | 'fly' | 'land'>('hold');
    const x = $derived(phase === 'hold' ? fromX : toX);
    const y = $derived(phase === 'hold' ? fromY : toY);

    onMount(() => {
        const t1 = setTimeout(() => {
            phase = 'fly';
        }, holdMs);

        const t2 = setTimeout(() => {
            phase = 'land';
            onArrive?.();
        }, holdMs + flyMs);

        const t3 = setTimeout(() => {
            onDone?.();
        }, holdMs + flyMs + 700);

        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
            clearTimeout(t3);
        };
    });
</script>

<div
    class="score-float"
    class:hold={phase === 'hold'}
    class:fly={phase === 'fly'}
    class:land={phase === 'land'}
    style="
        left: {x}px;
        top: {y}px;
        color: {color};
        --fly-ms: {flyMs}ms;
    "
    data-testid="score-float"
    aria-hidden="true"
>
    {text}
</div>

<style>
    .score-float {
        position: fixed;
        z-index: 99999;
        transform: translate(-50%, -50%);
        font-family: ui-sans-serif, system-ui, sans-serif;
        font-weight: 800;
        font-size: clamp(1.35rem, 3.5vw, 1.85rem);
        white-space: nowrap;
        pointer-events: none;
        text-shadow:
            0 1px 2px rgba(0, 0, 0, 0.9),
            0 0 12px color-mix(in srgb, currentColor 45%, transparent);
        transition:
            left var(--fly-ms, 550ms) cubic-bezier(0.33, 1, 0.4, 1),
            top var(--fly-ms, 550ms) cubic-bezier(0.33, 1, 0.4, 1),
            transform var(--fly-ms, 550ms) cubic-bezier(0.33, 1, 0.4, 1),
            opacity 0.35s ease;
    }

    .score-float.hold {
        animation: pop-in 0.28s ease-out;
        transition: none;
    }

    .score-float.fly {
        transform: translate(-50%, -50%) scale(1.08);
    }

    .score-float.land {
        transform: translate(-50%, -50%) scale(0.85);
        opacity: 0;
    }

    @keyframes pop-in {
        from {
            opacity: 0;
            transform: translate(-50%, -40%) scale(0.7);
        }
        to {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1.15);
        }
    }
</style>
