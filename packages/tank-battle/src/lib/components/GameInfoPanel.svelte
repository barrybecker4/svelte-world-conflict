<script lang="ts">
    import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
    import { countAliveTanks, sortPlayersByHealth } from '#lib/game/ui/leaderboard.js';
    import { AudioButton, Button, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';
    import TankHealthBar from './common/TankHealthBar.svelte';
    import PlayerLeaderboard from './info-panel/PlayerLeaderboard.svelte';

    interface Props {
        gameState: TankBattleState;
        localSlotIndex: number | null;
        isSpectating: boolean;
        hasResigned?: boolean;
        isConnected?: boolean;
        /** First room connection still in flight: show "Connecting" instead of "Offline". */
        isConnecting?: boolean;
        countdownText?: string;
        onNewGame?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
        onShowInstructions?: () => void;
    }

    let {
        gameState,
        localSlotIndex,
        isSpectating,
        hasResigned = false,
        isConnected = false,
        isConnecting = false,
        countdownText = '',
        onNewGame = undefined,
        onResign = undefined,
        onLeave = undefined,
        onShowInstructions = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const aliveCount = $derived(countAliveTanks(gameState.players, gameState.tanks));

    const localPlayer = $derived(
        localSlotIndex !== null ? gameState.players.find(p => p.slotIndex === localSlotIndex) : null
    );

    const localTank = $derived(localSlotIndex !== null ? gameState.tanks[localSlotIndex] : null);

    const sortedPlayers = $derived(sortPlayersByHealth(gameState.players, gameState.tanks));

    const isFinished = $derived(gameState.phase === 'finished');
</script>

<div class="panel">
    <div class="status-section">
        <span class="status-label">MATCH STATUS</span>
        <span class="status-value">
            {#if gameState.phase === 'countdown' && countdownText}
                Starting in {countdownText}
            {:else if isFinished && gameState.endReason === 'idle_timeout'}
                Ended — idle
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
            <TankHealthBar tank={localTank} height="6px" />
            <span class="my-hp-text">
                {localTank.alive ? localTank.health : 0} / {localTank.maxHealth} HP
            </span>
        </div>
    {/if}

    <PlayerLeaderboard {sortedPlayers} {localSlotIndex} />

    <div class="controls-hint">
        <span class="controls-hint-desktop">
            <span class="controls-hint-line">← → or A / D: turn (hold)</span>
            <span class="controls-hint-line">↑ ↓ or W / S: forward / reverse</span>
            <span class="controls-hint-line">Space: fire</span>
        </span>
        <span class="controls-hint-mobile">
            <span class="controls-hint-line">◀ ▶: turn (hold)</span>
            <span class="controls-hint-line">▲ ▼: forward / reverse</span>
            <span class="controls-hint-line">FIRE: shoot</span>
        </span>
    </div>

    {#if isFinished && onNewGame}
        <div class="action-section">
            <Button
                variant="primary"
                size="md"
                onclick={onNewGame}
                customClass="new-game-btn"
                data-testid="new-game-btn">New Game</Button
            >
        </div>
    {:else if isSpectating && !isFinished && onLeave}
        <div class="action-section">
            <p class="action-notice">You can continue watching or leave the battle.</p>
            <Button variant="primary" size="md" onclick={onLeave} customClass="leave-btn">Leave</Button>
        </div>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions}>❓</IconButton>
        {/if}
        {#if onResign && !isFinished && !isSpectating && !hasResigned}
            <IconButton title="Resign" onclick={onResign} data-testid="resign-btn">🏳️</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    <div class="connection-status-bottom" data-testid="connection-status">
        <ConnectionStatus {isConnected} connecting={isConnecting} size="sm" />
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

    .my-hp-text {
        display: block;
        font-size: 0.8rem;
        color: #9ca3af;
        font-family: monospace;
        margin-top: 0.25rem;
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

    .controls-hint-desktop,
    .controls-hint-line {
        display: block;
    }

    .controls-hint-mobile {
        display: none;
    }

    @media (pointer: coarse) {
        .controls-hint-desktop {
            display: none;
        }

        .controls-hint-mobile {
            display: block;
        }
    }

    .action-section {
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

    :global(.leave-btn),
    :global(.new-game-btn) {
        width: 100%;
    }

    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: auto;
    }

    .connection-status-bottom {
        margin-top: 0.75rem;
        padding-top: 0.5rem;
        border-top: 1px solid #374151;
    }
</style>
