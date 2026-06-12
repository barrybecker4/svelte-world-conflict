<script lang="ts">
    import type { TankBattleState } from '$lib/game/entities/gameTypes';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import { healthBarColor } from '$lib/game/rendering/healthBarColor';
    import { AudioButton, Button } from 'shared-ui';

    interface Props {
        state: TankBattleState;
        localSlotIndex: number | null;
        isSpectating: boolean;
        showResultOverlay?: boolean;
        onPlayAgain?: () => void;
    }

    let { state, localSlotIndex, isSpectating, showResultOverlay = false, onPlayAgain }: Props = $props();

    const aliveCount = $derived(
        state.players.filter(p => state.tanks[p.slotIndex]?.alive).length
    );

    const winner = $derived(
        state.winnerId !== undefined
            ? state.players.find(p => p.slotIndex === state.winnerId)
            : null
    );
</script>

<div class="hud">
    <div class="status-bar">
        <span class="alive-count">{aliveCount} tank{aliveCount === 1 ? '' : 's'} remaining</span>
        <div class="status-actions">
            {#if isSpectating}
                <span class="spectate-banner">Eliminated — spectating</span>
            {/if}
            <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        </div>
    </div>

    <div class="player-bars">
        {#each state.players as player}
            {@const tank = state.tanks[player.slotIndex]}
            {#if tank}
                <div class="player-row" class:eliminated={!tank.alive} class:local={player.slotIndex === localSlotIndex}>
                    <span class="player-dot" style="background: {player.color}"></span>
                    <span class="player-name">{player.name}</span>
                    <div class="hp-bar">
                        <div
                            class="hp-fill"
                            style="width: {(tank.health / tank.maxHealth) * 100}%; background: {healthBarColor(tank.health / tank.maxHealth)}"
                        ></div>
                    </div>
                </div>
            {/if}
        {/each}
    </div>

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
</div>

<style>
    .hud {
        position: relative;
    }

    .status-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.75rem;
        color: #94a3b8;
    }

    .status-actions {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .spectate-banner {
        color: #f97316;
        font-weight: 600;
    }

    .player-bars {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 1rem;
    }

    .player-row {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.25rem 0.5rem;
        background: rgba(255, 255, 255, 0.04);
        border-radius: 6px;
        font-size: 0.85rem;
    }

    .player-row.eliminated {
        opacity: 0.4;
    }

    .player-row.local {
        border: 1px solid var(--game-accent);
    }

    .player-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
    }

    .hp-bar {
        width: 36px;
        height: 2px;
        background: rgba(0, 0, 0, 0.35);
        border-radius: 2px;
        overflow: hidden;
    }

    .hp-fill {
        height: 100%;
        transition: width 0.15s;
    }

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
