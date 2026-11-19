<script lang="ts">
    import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
    import { RematchActions } from 'shared-ui';

    interface Props {
        state: TankBattleState;
        showResultOverlay?: boolean;
        rematchBusy?: boolean;
        rematchError?: string | null;
        hasRematch?: boolean;
        onRematch?: () => void;
        onJoinRematch?: () => void;
        onHome?: () => void;
    }

    let {
        state,
        showResultOverlay = $bindable(false),
        rematchBusy = false,
        rematchError = null,
        hasRematch = false,
        onRematch,
        onJoinRematch,
        onHome
    }: Props = $props();

    const winner = $derived(
        state.winnerId !== undefined ? state.players.find(p => p.slotIndex === state.winnerId) : null
    );

    function dismiss() {
        showResultOverlay = false;
    }
</script>

{#if state.phase === 'finished' && showResultOverlay}
    <div class="overlay" role="presentation">
        <div
            class="result-card"
            role="dialog"
            aria-label="Game result"
            onclick={e => e.stopPropagation()}
            onkeydown={e => e.stopPropagation()}
        >
            {#if state.endReason === 'idle_timeout'}
                <h2>Game ended — players were idle</h2>
            {:else if winner}
                <h2>{winner.name} wins!</h2>
            {:else}
                <h2>Draw!</h2>
            {/if}

            <div class="actions">
                <RematchActions
                    {hasRematch}
                    {rematchBusy}
                    {rematchError}
                    {onRematch}
                    {onJoinRematch}
                />
                {#if onHome}
                    <button type="button" class="secondary-btn" data-testid="result-home" onclick={onHome}>
                        Home
                    </button>
                {/if}
                <button type="button" class="secondary-btn" data-testid="result-dismiss" onclick={dismiss}>
                    Close
                </button>
            </div>
        </div>
    </div>
{/if}

<style>
    .overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.6);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 50;
    }

    .result-card {
        background: #1e293b;
        border: 2px solid var(--game-accent);
        border-radius: 12px;
        padding: 2rem 3rem;
        text-align: center;
        box-shadow: 0 0 40px var(--game-accent-glow);
        max-width: min(24rem, calc(100vw - 2rem));
    }

    .result-card h2 {
        color: var(--game-accent);
        font-size: 1.75rem;
        margin: 0 0 1rem;
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
        align-items: center;
    }

    .secondary-btn {
        background: transparent;
        border: 1px solid #64748b;
        color: #e2e8f0;
        border-radius: 0.5rem;
        padding: 0.5rem 1rem;
        font-weight: 600;
        cursor: pointer;
    }

    .secondary-btn:hover {
        border-color: #94a3b8;
    }
</style>
