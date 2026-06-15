<script lang="ts">
    import { onMount } from 'svelte';
    import { Button } from 'shared-ui';
    import { dndAudioSystem } from '$lib/client/audio/DndAudioSystem';
    import { SOUNDS } from '$lib/client/audio/sounds';

    interface Props {
        outcome: 'success' | 'failure';
        scenarioTitle: string;
        onLeave: () => void;
    }

    let { outcome, scenarioTitle, onLeave }: Props = $props();

    const headline = $derived(
        outcome === 'success' ? 'Adventure complete' : 'Adventure ended in defeat'
    );

    onMount(() => {
        dndAudioSystem.playSound(outcome === 'success' ? SOUNDS.GAME_VICTORY : SOUNDS.GAME_DEFEAT);
    });
</script>

<div class="game-end-overlay" role="dialog" aria-labelledby="game-end-title">
    <div class="game-end-card">
        <h2 id="game-end-title" class="text-xl font-bold text-amber-100">{headline}</h2>
        <p class="mt-2 text-stone-300">
            {#if outcome === 'success'}
                The party has completed the primary objective in <em>{scenarioTitle}</em>. Read the
                epilogue in the chat log below.
            {:else}
                The party could not overcome the challenges of <em>{scenarioTitle}</em>. The tale
                ends here.
            {/if}
        </p>
        <Button variant="primary" class="mt-4" onclick={onLeave}>Play again</Button>
    </div>
</div>

<style>
    .game-end-overlay {
        position: fixed;
        inset: 0;
        z-index: 50;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding: 2rem 1rem;
        background: rgb(0 0 0 / 0.35);
        pointer-events: auto;
    }
    .game-end-card {
        max-width: 28rem;
        padding: 1.5rem;
        border-radius: 0.5rem;
        border: 2px solid rgb(217 119 6 / 0.9);
        box-shadow:
            0 0 0 1px rgb(251 191 36 / 0.25),
            0 12px 40px rgb(0 0 0 / 0.45);
        background: rgb(41 37 36 / 0.95);
    }
</style>
