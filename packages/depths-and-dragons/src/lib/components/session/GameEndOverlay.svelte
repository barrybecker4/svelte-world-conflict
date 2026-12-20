<script lang="ts">
    import { onMount } from 'svelte';
    import { Button, RematchActions, useDraggableModal } from 'shared-ui';
    import { dndAudioSystem } from '#lib/client/audio/DndAudioSystem.js';
    import { SOUNDS } from '#lib/client/audio/sounds.js';

    interface Props {
        outcome: 'success' | 'failure';
        scenarioTitle: string;
        onLeave: () => void;
        hasRematch?: boolean;
        rematchBusy?: boolean;
        rematchError?: string | null;
        onRematch?: () => void;
        onJoinRematch?: () => void;
    }

    let {
        outcome,
        scenarioTitle,
        onLeave,
        hasRematch = false,
        rematchBusy = false,
        rematchError = null,
        onRematch,
        onJoinRematch
    }: Props = $props();

    const headline = $derived(outcome === 'success' ? 'Adventure complete' : 'Adventure ended in defeat');

    let cardEl = $state<HTMLDivElement | undefined>(undefined);
    let headerEl = $state<HTMLDivElement | undefined>(undefined);

    useDraggableModal(
        () => true,
        () => (cardEl ? { wrapper: cardEl, header: headerEl } : null)
    );

    onMount(() => {
        dndAudioSystem.playSound(outcome === 'success' ? SOUNDS.GAME_VICTORY : SOUNDS.GAME_DEFEAT);
    });
</script>

<div class="game-end-overlay" role="dialog" aria-labelledby="game-end-title">
    <div class="game-end-card" bind:this={cardEl}>
        <div class="game-end-header" bind:this={headerEl}>
            <span class="drag-grip" aria-hidden="true">⠿</span>
            <h2 id="game-end-title" class="text-xl font-bold text-amber-100">{headline}</h2>
        </div>
        <div class="game-end-body">
            <p class="text-stone-300">
                {#if outcome === 'success'}
                    The party has completed the primary objective in <em>{scenarioTitle}</em>. Read the epilogue in the
                    chat log below.
                {:else}
                    The party could not overcome the challenges of <em>{scenarioTitle}</em>. The tale ends here.
                {/if}
            </p>
            <div class="mt-4 flex flex-col gap-2">
                <RematchActions
                    {hasRematch}
                    {rematchBusy}
                    {rematchError}
                    {onRematch}
                    {onJoinRematch}
                />
                <Button variant="secondary" onclick={onLeave}>Home</Button>
            </div>
        </div>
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
        /* No full-screen backdrop or pointer capture: the card can be dragged
           aside and the chat/narration behind must stay readable and clickable. */
        pointer-events: none;
    }
    .game-end-card {
        max-width: 28rem;
        width: 100%;
        border-radius: 0.5rem;
        border: 2px solid rgb(217 119 6 / 0.9);
        box-shadow:
            0 0 0 1px rgb(251 191 36 / 0.25),
            0 12px 40px rgb(0 0 0 / 0.45);
        background: rgb(41 37 36 / 0.95);
        pointer-events: auto;
    }
    .game-end-header {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.75rem 1rem;
        border-bottom: 1px solid rgb(217 119 6 / 0.4);
        cursor: move;
        touch-action: none;
        user-select: none;
    }
    .drag-grip {
        color: rgb(217 119 6 / 0.9);
        font-size: 1.1rem;
        line-height: 1;
    }
    .game-end-header h2 {
        margin: 0;
    }
    .game-end-body {
        padding: 1rem 1.5rem 1.5rem;
    }
</style>
