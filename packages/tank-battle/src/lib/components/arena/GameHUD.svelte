<script lang="ts">
    import type { TankBattleState } from '$lib/game/entities/gameTypes';
    import { Button } from 'shared-ui';

    interface Props {
        state: TankBattleState;
        showResultOverlay?: boolean;
        onPlayAgain?: () => void;
    }

    let { state, showResultOverlay = false, onPlayAgain }: Props = $props();

    const winner = $derived(
        state.winnerId !== undefined
            ? state.players.find(p => p.slotIndex === state.winnerId)
            : null
    );
</script>

{#if state.phase === 'finished' && showResultOverlay}
    <div class="overlay">
        <div class="result-card">
            {#if winner}
                <h2>{winner.name} wins!</h2>
            {:else}
                <h2>Draw!</h2>
            {/if}
            {#if onPlayAgain}
                <Button
                    variant="primary"
                    size="lg"
                    onclick={onPlayAgain}
                    data-testid="play-again-btn"
                >
                    Play again
                </Button>
            {/if}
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
    }

    .result-card h2 {
        color: var(--game-accent);
        font-size: 1.75rem;
        margin: 0 0 1.5rem;
    }
</style>
