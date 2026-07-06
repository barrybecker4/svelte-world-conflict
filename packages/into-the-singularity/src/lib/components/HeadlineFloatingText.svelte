<script lang="ts">
    import { onMount } from 'svelte';

    const DURATION_MS = 2500;

    interface Props {
        text: string;
        color?: string;
        onDone?: () => void;
    }

    let { text, color = '#22c55e', onDone }: Props = $props();

    onMount(() => {
        const id = setTimeout(() => {
            onDone?.();
        }, DURATION_MS);
        return () => clearTimeout(id);
    });
</script>

<div class="headline-floating" style="color: {color};">
    {text}
</div>

<style>
    .headline-floating {
        position: fixed;
        left: 50%;
        top: 160px;
        transform: translate(-50%, -50%);
        font-weight: bold;
        font-size: 1.35rem;
        white-space: nowrap;
        pointer-events: none;
        z-index: 99998;
        text-shadow:
            2px 2px 4px rgba(0, 0, 0, 0.9),
            0 0 8px rgba(0, 0, 0, 0.5);
        animation: headlineFloatUp 2.5s ease-out forwards;
    }

    @keyframes headlineFloatUp {
        0% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1);
        }
        50% {
            opacity: 1;
            transform: translate(-50%, -70%) scale(1.1);
        }
        100% {
            opacity: 0;
            transform: translate(-50%, -90%) scale(0.95);
        }
    }
</style>
