<script lang="ts">
    import { Button } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';

    interface Props {
        localWon: boolean;
        winnerName: string;
        busy?: boolean;
        onRematch: () => void;
        onHome: () => void;
        onClose: () => void;
    }

    let { localWon, winnerName, busy = false, onRematch, onHome, onClose }: Props = $props();

    let cardEl = $state<HTMLDivElement | null>(null);
    let fanfarePlayed = false;

    $effect(() => {
        const sound = localWon ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
        if (fanfarePlayed || typeof window === 'undefined') return;
        fanfarePlayed = true;
        void audioSystem.playSound(sound).catch(() => {});
    });

    $effect(() => {
        cardEl?.focus();
    });

    function onKeydown(event: KeyboardEvent) {
        if (event.key === 'Escape') onClose();
    }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="result-overlay" data-testid="result-dialog">
    <div
        class="result-card"
        bind:this={cardEl}
        role="dialog"
        aria-modal="true"
        aria-label={localWon ? 'Victory' : 'Defeat'}
        tabindex="-1"
        data-outcome={localWon ? 'victory' : 'defeat'}
    >
        <h2 class:victory={localWon} data-testid="result-outcome">{localWon ? 'Victory' : 'Defeat'}</h2>
        <p class="winner-line" data-testid="result-winner">
            {#if localWon}
                You cracked the secret.
            {:else}
                {winnerName} cracked the secret.
            {/if}
        </p>
        <div class="actions">
            <Button variant="primary" disabled={busy} onclick={onRematch} data-testid="rematch">Rematch</Button>
            <Button variant="ghost" onclick={onHome}>Home</Button>
            <Button variant="secondary" onclick={onClose} data-testid="result-close">Close</Button>
        </div>
    </div>
</div>

<style>
    .result-overlay {
        position: fixed;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(2, 6, 14, 0.62);
        z-index: var(--z-modal, 2000);
        padding: 1rem;
    }
    .result-card {
        background: rgba(9, 13, 22, 0.96);
        border: 1px solid #33415c;
        border-radius: 14px;
        padding: 1.5rem 1.75rem;
        text-align: center;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        width: min(28rem, 100%);
    }
    .result-card:focus-visible {
        outline: 2px solid var(--game-accent-400, #22d3ee);
        outline-offset: 3px;
    }
    .result-card h2 {
        margin: 0;
        font-size: 2.2rem;
        color: #f87171;
    }
    .result-card h2.victory {
        color: #4ade80;
    }
    .winner-line {
        margin: 0;
        color: #e2e8f0;
        font-size: 1.15rem;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
        align-items: center;
        margin-top: 0.25rem;
    }
</style>
