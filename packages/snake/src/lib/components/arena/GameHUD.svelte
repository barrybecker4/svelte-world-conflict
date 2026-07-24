<script lang="ts">
    import type { SnakeState } from '$lib/game/entities/gameTypes';
    import { lengthInWidths } from '$lib/game/settings/resolveSettings';

    interface Props {
        state: SnakeState;
        showResultOverlay?: boolean;
    }

    let { state, showResultOverlay = $bindable(false) }: Props = $props();

    const winners = $derived(
        (state.matchWinnerIds ?? [])
            .map(id => state.players.find(p => p.slotIndex === id))
            .filter(Boolean)
    );

    const thickness = $derived(state.gameplaySettings.snakeThickness);
</script>

<div class="hud" data-testid="game-hud">
    <div class="hud-left">
        Round {state.roundNumber}/{state.totalRounds}
        {#if state.phase === 'interstitial'}
            <span class="muted">
                {#if state.roundWinnerId !== undefined}
                    — {state.players.find(p => p.slotIndex === state.roundWinnerId)?.name ?? 'Someone'} wins round
                {:else}
                    — Round draw
                {/if}
            </span>
        {/if}
    </div>
    <div class="hud-right">
        {#each state.players as player (player.slotIndex)}
            {@const snake = state.snakes[player.slotIndex]}
            <span class="pill" style="--c: {player.color}">
                {player.name}
                {Math.round(lengthInWidths(snake?.length ?? 0, thickness) * 10) / 10}
                · W{state.roundWins[player.slotIndex] ?? 0}
            </span>
        {/each}
    </div>
</div>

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
            {#if winners.length === 1}
                <h2>{winners[0]!.name} wins the match!</h2>
            {:else if winners.length > 1}
                <h2>Shared victory: {winners.map(w => w!.name).join(', ')}</h2>
            {:else}
                <h2>Match over</h2>
            {/if}
            <p class="dismiss-hint">Click anywhere to dismiss</p>
        </div>
    </div>
{/if}

<style>
    .hud {
        position: absolute;
        inset: 0.5rem 0.5rem auto;
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        pointer-events: none;
        z-index: 5;
        font-size: 0.85rem;
        color: #e2e8f0;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
    }
    .hud-right {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        justify-content: flex-end;
    }
    .pill {
        background: color-mix(in srgb, var(--c) 25%, rgba(15, 23, 42, 0.85));
        border: 1px solid color-mix(in srgb, var(--c) 60%, transparent);
        border-radius: 999px;
        padding: 0.15rem 0.55rem;
    }
    .muted {
        opacity: 0.75;
    }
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
        border: 2px solid var(--game-accent-primary, #4ade80);
        border-radius: 12px;
        padding: 2rem 3rem;
        text-align: center;
    }
    .result-card h2 {
        color: var(--game-accent-primary, #4ade80);
        font-size: 1.5rem;
        margin: 0 0 0.75rem;
    }
    .dismiss-hint {
        color: #6b7280;
        font-size: 0.8rem;
        margin: 0;
    }
</style>
