<script lang="ts">
    import type { SnakeState } from '#lib/game/entities/gameTypes.js';
    import { buildLeaderboard } from '#lib/game/ui/leaderboard.js';
    import { AudioButton, Button, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';
    import PlayerLeaderboard from './info-panel/PlayerLeaderboard.svelte';
    import { lengthInWidths } from '#lib/game/settings/resolveSettings.js';

    interface Props {
        gameState: SnakeState;
        localSlotIndex: number | null;
        isSpectating: boolean;
        hasResigned?: boolean;
        isConnected?: boolean;
        reconnecting?: boolean;
        connecting?: boolean;
        reconnectingSlots?: ReadonlySet<number>;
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
        reconnecting = false,
        connecting = false,
        reconnectingSlots = new Set(),
        countdownText = '',
        onNewGame = undefined,
        onResign = undefined,
        onLeave = undefined,
        onShowInstructions = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const rows = $derived(buildLeaderboard(gameState));
    const aliveCount = $derived(rows.filter(r => r.alive).length);
    const localPlayer = $derived(
        localSlotIndex !== null ? gameState.players.find(p => p.slotIndex === localSlotIndex) : null
    );
    const localSnake = $derived(localSlotIndex !== null ? gameState.snakes[localSlotIndex] : null);
    const isFinished = $derived(gameState.phase === 'finished');
    const thickness = $derived(gameState.gameplaySettings.snakeThickness);
</script>

<div class="panel">
    <div class="status-section">
        <span class="status-label">MATCH STATUS</span>
        <span class="status-value">
            {#if gameState.phase === 'countdown' && countdownText}
                Starting in {countdownText}
            {:else if gameState.phase === 'interstitial'}
                Between rounds
            {:else if isFinished && gameState.endReason === 'idle_timeout'}
                Ended — idle
            {:else if isFinished}
                Match over
            {:else}
                {aliveCount} snake{aliveCount === 1 ? '' : 's'} remaining
            {/if}
        </span>
        {#if isSpectating && !isFinished}
            <span class="spectate-banner">Eliminated — spectating</span>
        {/if}
    </div>

    {#if localPlayer && localSnake}
        <div class="my-stats">
            <h3>Your Snake</h3>
            <div class="my-stats-row">
                <span class="player-dot" style="background: {localPlayer.color}"></span>
                <span class="my-name">{localPlayer.name}</span>
            </div>
            <span class="my-hp-text">
                Length {Math.round(lengthInWidths(localSnake.length, thickness) * 10) / 10}
                {localSnake.alive ? '' : ' (out)'}
            </span>
        </div>
    {/if}

    <PlayerLeaderboard {rows} {reconnectingSlots} />

    {#if isFinished && onNewGame}
        <div class="action-section">
            <Button variant="primary" size="md" onclick={onNewGame} data-testid="new-game-button">New Game</Button>
        </div>
    {:else if onLeave}
        <div class="action-section">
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
        <ConnectionStatus {isConnected} {reconnecting} {connecting} finished={isFinished} size="sm" />
    </div>
</div>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Snake"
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
        gap: 0.75rem;
    }
    .status-label {
        font-size: 0.7rem;
        letter-spacing: 0.08em;
        color: #64748b;
    }
    .status-value {
        font-size: 0.95rem;
        color: #e2e8f0;
    }
    .spectate-banner {
        color: #fbbf24;
        font-size: 0.8rem;
    }
    .my-stats h3 {
        margin: 0 0 0.35rem;
        font-size: 0.85rem;
        color: #94a3b8;
    }
    .my-stats-row {
        display: flex;
        align-items: center;
        gap: 0.4rem;
    }
    .player-dot {
        width: 0.65rem;
        height: 0.65rem;
        border-radius: 50%;
    }
    .my-hp-text {
        font-size: 0.8rem;
        color: #cbd5e1;
    }
    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-top: auto;
    }
    .connection-status-bottom {
        margin-top: 0.5rem;
    }
</style>
