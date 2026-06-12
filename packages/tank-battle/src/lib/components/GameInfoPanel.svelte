<script lang="ts">
    import type { TankBattleState } from '$lib/game/entities/gameTypes';
    import { healthBarColor } from '$lib/game/rendering/healthBarColor';
    import { AudioButton, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import { VERSION } from '$lib/version';
    import PlayerLeaderboard from './info-panel/PlayerLeaderboard.svelte';

    interface Props {
        gameState: TankBattleState;
        localSlotIndex: number | null;
        isSpectating: boolean;
        isConnected?: boolean;
        countdownText?: string;
        onPlayAgain?: () => void;
        onLeave?: () => void;
        onShowInstructions?: () => void;
    }

    let {
        gameState,
        localSlotIndex,
        isSpectating,
        isConnected = false,
        countdownText = '',
        onPlayAgain = undefined,
        onLeave = undefined,
        onShowInstructions = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const aliveCount = $derived(
        gameState.players.filter(p => gameState.tanks[p.slotIndex]?.alive).length
    );

    const localPlayer = $derived(
        localSlotIndex !== null ? gameState.players.find(p => p.slotIndex === localSlotIndex) : null
    );

    const localTank = $derived(
        localSlotIndex !== null ? gameState.tanks[localSlotIndex] : null
    );

    const sortedPlayers = $derived(
        [...gameState.players]
            .filter(p => gameState.tanks[p.slotIndex])
            .sort((a, b) => {
                const aTank = gameState.tanks[a.slotIndex];
                const bTank = gameState.tanks[b.slotIndex];
                const aHealth = aTank?.alive ? aTank.health : 0;
                const bHealth = bTank?.alive ? bTank.health : 0;
                if (bHealth !== aHealth) return bHealth - aHealth;
                return a.slotIndex - b.slotIndex;
            })
            .map(p => ({ ...p, tank: gameState.tanks[p.slotIndex]! }))
    );

    const isFinished = $derived(gameState.phase === 'finished');
</script>

<div class="panel">
    <div class="status-section">
        <span class="status-label">MATCH STATUS</span>
        <span class="status-value">
            {#if gameState.phase === 'countdown' && countdownText}
                Starting in {countdownText}
            {:else if isFinished}
                Battle over
            {:else}
                {aliveCount} tank{aliveCount === 1 ? '' : 's'} remaining
            {/if}
        </span>
        {#if isSpectating && !isFinished}
            <span class="spectate-banner">Eliminated — spectating</span>
        {/if}
    </div>

    {#if localPlayer && localTank}
        <div class="my-stats">
            <h3>Your Tank</h3>
            <div class="my-stats-row">
                <span class="player-dot" style="background: {localPlayer.color}"></span>
                <span class="my-name">{localPlayer.name}</span>
            </div>
            <div class="my-hp-bar">
                <div
                    class="my-hp-fill"
                    style="width: {localTank.alive ? (localTank.health / localTank.maxHealth) * 100 : 0}%; background: {healthBarColor(localTank.health / localTank.maxHealth)}"
                ></div>
            </div>
            <span class="my-hp-text">
                {localTank.alive ? localTank.health : 0} / {localTank.maxHealth} HP
            </span>
        </div>
    {/if}

    <PlayerLeaderboard {sortedPlayers} {localSlotIndex} />

    <div class="controls-hint">
        <span>Arrows to drive · Space to fire</span>
    </div>

    {#if isFinished && onPlayAgain}
        <div class="game-over-actions">
            <button class="action-btn" onclick={onPlayAgain} data-testid="play-again-btn">
                Play again
            </button>
        </div>
    {/if}

    {#if isSpectating && !isFinished && onLeave}
        <div class="action-section">
            <p class="action-notice">You can continue watching or leave the battle.</p>
            <button class="action-btn" onclick={onLeave}>Leave</button>
        </div>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions}>❓</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    <div class="connection-status connection-status-bottom" class:connected={isConnected} data-testid="connection-status">
        <span class="status-dot"></span>
        {isConnected ? 'Connected' : 'Disconnected'}
    </div>
</div>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Tank Battle"
    gameVersion={VERSION}
    playerName={localPlayer?.name}
    onclose={() => (showFeedbackDialog = false)}
/>

<style>
    .panel {
        padding: 1rem;
        color: #e5e7eb;
        display: flex;
        flex-direction: column;
        min-height: 100%;
    }

    h3 {
        font-size: 0.9rem;
        color: #9ca3af;
        margin: 0 0 0.5rem 0;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .status-section {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        margin-bottom: 0.75rem;
    }

    .status-label {
        font-size: 0.75rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .status-value {
        font-size: 0.95rem;
        font-weight: bold;
        color: var(--game-accent);
        font-family: monospace;
    }

    .spectate-banner {
        color: #f97316;
        font-weight: 600;
        font-size: 0.85rem;
    }

    .my-stats {
        padding: 0.75rem;
        background: rgba(34, 211, 238, 0.08);
        border: 1px solid rgba(34, 211, 238, 0.25);
        border-radius: 8px;
        margin-bottom: 1rem;
    }

    .my-stats-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.5rem;
    }

    .player-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .my-name {
        font-weight: 600;
        font-size: 0.9rem;
    }

    .my-hp-bar {
        height: 6px;
        background: rgba(0, 0, 0, 0.35);
        border-radius: 3px;
        overflow: hidden;
        margin-bottom: 0.25rem;
    }

    .my-hp-fill {
        height: 100%;
        transition: width 0.15s;
    }

    .my-hp-text {
        font-size: 0.8rem;
        color: #9ca3af;
        font-family: monospace;
    }

    .controls-hint {
        padding: 0.75rem;
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid #374151;
        border-radius: 6px;
        color: #9ca3af;
        font-size: 0.8rem;
        text-align: center;
        margin-bottom: 0.75rem;
    }

    .action-section,
    .game-over-actions {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-bottom: 0.75rem;
    }

    .action-notice {
        color: #9ca3af;
        font-size: 0.85rem;
        margin: 0 0 0.75rem 0;
        text-align: center;
    }

    .action-btn {
        width: 100%;
        padding: 0.75rem 1.5rem;
        background: linear-gradient(135deg, var(--game-accent-strong), var(--game-accent));
        border: none;
        border-radius: 8px;
        color: #0a0a14;
        font-weight: 600;
        font-size: 0.9rem;
        cursor: pointer;
        transition: all 0.2s;
    }

    .action-btn:hover {
        filter: brightness(1.1);
        transform: scale(1.02);
    }

    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: auto;
    }

    .connection-status {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.8rem;
        color: #ef4444;
    }

    .connection-status.connected {
        color: #22c55e;
    }

    .connection-status-bottom {
        margin-top: 0.75rem;
        padding-top: 0.5rem;
        border-top: 1px solid #374151;
        font-size: 0.75rem;
    }

    .status-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: currentColor;
    }
</style>
