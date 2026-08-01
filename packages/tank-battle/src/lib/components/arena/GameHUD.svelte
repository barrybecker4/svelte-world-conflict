<script lang="ts">
    import type { TankBattleState } from '$lib/game/entities/gameTypes';

    interface Props {
        state: TankBattleState;
        showResultOverlay?: boolean;
    }

    let { state, showResultOverlay = $bindable(false) }: Props = $props();

    const winner = $derived(
        state.winnerId !== undefined ? state.players.find(p => p.slotIndex === state.winnerId) : null
    );
</script>

{#if state.phase === 'finished' && showResultOverlay}
    <div
        class="overlay"
        role="button"
        tabindex="0"
        aria-label="Dismiss result"
        onclick={() => (showResultOverlay = false)}
        onkeydown={e => (e.key === 'Enter' || e.key === ' ' ? (showResultOverlay = false) : null)}
    >
        <div class="result-card">
            {#if state.endReason === 'idle_timeout'}
                <h2>Game ended — players were idle</h2>
            {:else if winner}
                <h2>{winner.name} wins!</h2>
            {:else}
                <h2>Draw!</h2>
            {/if}
            <p class="dismiss-hint">Tap anywhere to dismiss</p>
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
        cursor: pointer;
    }

    .result-card {
        background: #1e293b;
        border: 2px solid var(--game-accent);
        border-radius: 12px;
        padding: 2rem 3rem;
        text-align: center;
        box-shadow: 0 0 40px var(--game-accent-glow);
    }

    .result-card h2 {
        color: var(--game-accent);
        font-size: 1.75rem;
        margin: 0 0 0.75rem;
    }

    .dismiss-hint {
        color: #6b7280;
        font-size: 0.8rem;
        margin: 0;
    }
</style>
