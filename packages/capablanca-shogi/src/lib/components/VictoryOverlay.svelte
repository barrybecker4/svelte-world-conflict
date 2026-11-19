<script lang="ts">
    import type { Player } from '#lib/game/types.js';

    interface Props {
        winner: Player | 'draw';
        winnerName: string;
        ondismiss: () => void;
        onplayagain: () => void;
    }

    let { winner, winnerName, ondismiss, onplayagain }: Props = $props();

    const colorLabel = $derived(winner === 'draw' ? '' : winner === 0 ? 'White' : 'Black');
    const colorStyle = $derived(winner === 0 ? '#f0e6cc' : winner === 1 ? '#9ca3af' : '#d4a853');
</script>

<div
    class="overlay"
    role="button"
    tabindex="0"
    aria-label="Dismiss result"
    onclick={ondismiss}
    onkeydown={e => (e.key === 'Enter' || e.key === ' ') && ondismiss()}
>
    <div
        class="card"
        role="button"
        tabindex="-1"
        onclick={e => e.stopPropagation()}
        onkeydown={e => e.stopPropagation()}
    >
        <div class="crown">♛</div>

        {#if winner === 'draw'}
            <h2 class="headline">Draw!</h2>
            <p class="subline">A hard-fought game with no victor.</p>
        {:else}
            <h2 class="headline">
                <span style="color: {colorStyle};">{colorLabel}</span> wins!
            </h2>
            <p class="subline">{winnerName} captures the king.</p>
        {/if}

        <div class="actions">
            <button class="btn-primary" onclick={onplayagain}>Play again</button>
            <button class="btn-ghost" onclick={ondismiss}>Dismiss</button>
        </div>
    </div>
</div>

<style>
    .overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.72);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 60;
        cursor: pointer;
        animation: fade-in 0.25s ease;
    }

    @keyframes fade-in {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }

    .card {
        background: #1e293b;
        border: 2px solid #d4a853;
        border-radius: 16px;
        padding: 2.25rem 2.75rem;
        text-align: center;
        box-shadow:
            0 0 60px rgba(212, 168, 83, 0.35),
            0 8px 32px rgba(0, 0, 0, 0.6);
        cursor: default;
        animation: pop-in 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
        max-width: 360px;
        width: 90vw;
    }

    @keyframes pop-in {
        from {
            transform: scale(0.75);
            opacity: 0;
        }
        to {
            transform: scale(1);
            opacity: 1;
        }
    }

    .crown {
        font-size: 3rem;
        line-height: 1;
        margin-bottom: 0.75rem;
        filter: drop-shadow(0 0 8px rgba(212, 168, 83, 0.7));
    }

    .headline {
        margin: 0 0 0.4rem;
        font-size: 2rem;
        font-weight: 800;
        color: #f1f5f9;
        line-height: 1.1;
    }

    .subline {
        margin: 0 0 1.5rem;
        color: #94a3b8;
        font-size: 0.95rem;
    }

    .actions {
        display: flex;
        gap: 0.75rem;
        justify-content: center;
        flex-wrap: wrap;
    }

    .btn-primary {
        padding: 0.5rem 1.4rem;
        border-radius: 8px;
        border: none;
        background: linear-gradient(135deg, #d4a853, #7c9f6e);
        color: #0f172a;
        font-weight: 700;
        font-size: 0.95rem;
        cursor: pointer;
        transition: opacity 0.15s;
    }

    .btn-primary:hover {
        opacity: 0.88;
    }

    .btn-ghost {
        padding: 0.5rem 1.2rem;
        border-radius: 8px;
        border: 1px solid #374151;
        background: transparent;
        color: #94a3b8;
        font-size: 0.9rem;
        cursor: pointer;
        transition:
            border-color 0.15s,
            color 0.15s;
    }

    .btn-ghost:hover {
        border-color: #6b7280;
        color: #e2e8f0;
    }
</style>
