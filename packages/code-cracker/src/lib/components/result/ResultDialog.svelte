<script lang="ts">
    import { Button } from 'shared-ui';
    import { audioSystem } from '#lib/client/audio/index.js';
    import { resultPresentation } from '#lib/client/resultPresentation.js';
    import type { ColorIndex } from '#lib/game/types.js';
    import PegRow from '../guess-board/PegRow.svelte';

    interface Props {
        localWon: boolean;
        isMaster?: boolean;
        winnerName: string;
        secret?: ColorIndex[];
        /** Someone already started a rematch; this player still needs to join it. */
        rematchWaiting?: boolean;
        busy?: boolean;
        onRematch: () => void;
        onHome: () => void;
        onClose: () => void;
    }

    let {
        localWon,
        isMaster = false,
        winnerName,
        secret = [],
        rematchWaiting = false,
        busy = false,
        onRematch,
        onHome,
        onClose
    }: Props = $props();

    const presentation = $derived(resultPresentation({ isMaster, localWon, winnerName }));

    let cardEl = $state<HTMLDivElement | null>(null);
    let playedForKey: string | null = null;

    $effect(() => {
        const sound = presentation.fanfare;
        const key = `${presentation.outcome}:${winnerName}:${localWon}`;
        if (!sound || typeof window === 'undefined') return;
        if (playedForKey === key) return;
        playedForKey = key;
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
        aria-label={presentation.title}
        tabindex="-1"
        data-outcome={presentation.outcome}
    >
        <h2
            class:victory={presentation.outcome === 'victory'}
            class:cracked={presentation.outcome === 'cracked'}
            data-testid="result-outcome"
        >
            {presentation.title}
        </h2>
        <p class="winner-line" data-testid="result-winner">{presentation.body}</p>
        {#if secret.length > 0}
            <div class="secret" data-testid="result-secret">
                <span class="secret-label">Secret</span>
                <PegRow pegs={secret} />
            </div>
        {/if}
        {#if rematchWaiting}
            <p class="rematch-invite" role="status" data-testid="rematch-invite">
                A rematch is waiting. Click Rematch to join it.
            </p>
        {/if}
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
    .result-card h2.cracked {
        color: #94a3b8;
    }
    .rematch-invite {
        margin: 0;
        color: #fbbf24;
        font-weight: 600;
    }
    .winner-line {
        margin: 0;
        color: #e2e8f0;
        font-size: 1.15rem;
    }
    .secret {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.45rem;
        --peg-size: 2rem;
    }
    .secret-label {
        font-size: 0.75rem;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #94a3b8;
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
